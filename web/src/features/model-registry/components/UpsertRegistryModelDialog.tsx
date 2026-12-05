import { useId, useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";

import { Dialog } from "@/src/components/design-system/Dialog/Dialog";
import { Form } from "@/src/components/design-system/Form/Form";
import { ControlledSelectInput } from "@/src/components/design-system/fields/ControlledSelectInput/ControlledSelectInput";
import { MultiSelectTagInput } from "@/src/components/design-system/fields/MultiSelectTagInput/MultiSelectTagInput";
import { CodeMirrorEditor } from "@/src/components/editor/CodeMirrorEditor";
import {
  CAPABILITY_STATES,
  capabilitiesFromStates,
  getCapabilityState,
} from "@/src/features/model-registry/capabilityState";
import {
  defaultParamsFromFields,
  fieldsFromDefaultParams,
  providerOptionsError,
} from "@/src/features/model-registry/defaultParams";
import {
  MODEL_KIND_LABELS,
  MODEL_KINDS,
  modelHasKind,
  ModelKindSchema,
} from "@/src/features/model-registry/modelKinds";
import { showSuccessToast } from "@/src/features/notifications/showSuccessToast";
import {
  CAPABILITY_KEYS,
  CAPABILITY_LABELS,
  REGISTRY_MODEL_STATUSES,
  type RegistryModelRow,
} from "@/src/features/model-registry/validation";
import { useDebounce } from "@/src/hooks/useDebounce";
import { api } from "@/src/utils/api";

const AUTOMATIC_PRICING = "none";
const AUTOMATIC_LABEL = "Automatic";

const CAPABILITY_STATE_LABELS: Record<
  (typeof CAPABILITY_STATES)[number],
  string
> = {
  unknown: "Unknown",
  supported: "Supported",
  unsupported: "Not supported",
};

const CAPABILITY_DESCRIPTION =
  "Capabilities: leave a capability as Unknown if you have not checked it. Langfuse only warns about one marked Not supported.";

// Numbers are kept as text while editing and converted on submit.
const optionalPositiveInt = z
  .string()
  .trim()
  .refine((v) => v === "" || /^[1-9]\d*$/.test(v), "Enter a whole number");
// A token budget where 0 turns thinking off and -1 lets the provider decide.
const optionalWholeNumber = z
  .string()
  .trim()
  .refine((v) => v === "" || /^-?\d+$/.test(v), "Enter a whole number");
const optionalNumber = z
  .string()
  .trim()
  .refine((v) => v === "" || Number.isFinite(Number(v)), "Enter a number");

const FormSchema = z.object({
  provider: z.string().trim().min(1, "Provider is required"),
  modelId: z.string().trim().min(1, "Model ID is required"),
  displayName: z.string().trim().min(1, "Display name is required"),
  description: z.string(),
  status: z.enum(REGISTRY_MODEL_STATUSES),
  kinds: z.array(ModelKindSchema).min(1, "Pick at least one kind"),
  embeddingDimensions: optionalPositiveInt,
  embeddingMaxInputTokens: optionalPositiveInt,
  contextWindow: optionalPositiveInt,
  maxOutputTokens: optionalPositiveInt,
  tools: z.enum(CAPABILITY_STATES),
  vision: z.enum(CAPABILITY_STATES),
  jsonMode: z.enum(CAPABILITY_STATES),
  reasoning: z.enum(CAPABILITY_STATES),
  temperature: optionalNumber,
  topP: optionalNumber,
  maxTokens: optionalPositiveInt,
  maxReasoningTokens: optionalWholeNumber,
  providerOptions: z.string().superRefine((value, ctx) => {
    const message = providerOptionsError(value);
    if (message) ctx.addIssue({ code: "custom", message });
  }),
  pricingModelId: z.string(),
});
type FormValues = z.infer<typeof FormSchema>;

const toNumber = (value: string) => (value === "" ? undefined : Number(value));
const toText = (value: number | null | undefined) =>
  value === null || value === undefined ? "" : String(value);

function toFormValues(model?: RegistryModelRow): FormValues {
  return {
    provider: model?.provider ?? "",
    modelId: model?.modelId ?? "",
    displayName: model?.displayName ?? "",
    description: model?.description ?? "",
    status: model?.status ?? "active",
    kinds: model?.kinds ?? ["chat"],
    embeddingDimensions: toText(model?.details?.embedding?.dimensions),
    embeddingMaxInputTokens: toText(model?.details?.embedding?.maxInputTokens),
    contextWindow: toText(model?.contextWindow),
    maxOutputTokens: toText(model?.maxOutputTokens),
    tools: getCapabilityState(model?.capabilities ?? {}, "tools"),
    vision: getCapabilityState(model?.capabilities ?? {}, "vision"),
    jsonMode: getCapabilityState(model?.capabilities ?? {}, "jsonMode"),
    reasoning: getCapabilityState(model?.capabilities ?? {}, "reasoning"),
    ...fieldsFromDefaultParams(model?.defaultParams),
    // An automatic match stays automatic: saving it as a link would freeze it.
    pricingModelId:
      model?.pricingModel?.source === "linked"
        ? model.pricingModel.id
        : AUTOMATIC_PRICING,
  };
}

function getInitialPricingOption(model: RegistryModelRow | undefined) {
  const pricing = model?.pricingModel;
  if (pricing?.source === "linked") {
    return { value: pricing.id, label: pricing.modelName };
  }
  return {
    value: AUTOMATIC_PRICING,
    label: pricing
      ? `${AUTOMATIC_LABEL} (${pricing.modelName})`
      : AUTOMATIC_LABEL,
  };
}

/** UpsertRegistryModelDialog creates a registry model, or edits `model` when given. */
export function UpsertRegistryModelDialog({
  projectId,
  model,
  closeDialog,
}: {
  projectId: string;
  model?: RegistryModelRow;
  closeDialog: () => void;
}) {
  const formId = useId();
  const utils = api.useUtils();
  const form = useForm<FormValues>({
    resolver: zodResolver(FormSchema),
    defaultValues: toFormValues(model),
  });
  // The fields a model has follow its kinds: limits, capabilities and parameters are a chat
  // model's, and the vector size is an embedding model's.
  const kinds = useWatch({ control: form.control, name: "kinds" });
  const isChat = modelHasKind(kinds, "chat");
  const isEmbedding = modelHasKind(kinds, "embedding");

  // There are hundreds of model definitions, so the list is searched on the server. A search
  // that only filtered the first page would never reach definitions further down the alphabet.
  const [pricingOpen, setPricingOpen] = useState(false);
  const [pricingSearch, setPricingSearch] = useState("");
  const [pricingQuery, setPricingQuery] = useState("");
  const applyPricingQuery = useDebounce(setPricingQuery, 300);
  const [selectedPricing, setSelectedPricing] = useState(() =>
    getInitialPricingOption(model),
  );
  const pricingModels = api.models.getAll.useQuery(
    { projectId, searchString: pricingQuery, page: 0, limit: 100 },
    { refetchOnWindowFocus: false },
  );
  const pricingOptions = useMemo(
    () => [
      ...(pricingQuery
        ? []
        : [{ value: AUTOMATIC_PRICING, label: AUTOMATIC_LABEL }]),
      ...(pricingModels.data?.models ?? []).map((pricing) => ({
        value: pricing.id,
        label: pricing.modelName,
      })),
    ],
    [pricingModels.data, pricingQuery],
  );

  const upsert = api.modelRegistry.upsert.useMutation({
    onSuccess: async () => {
      await utils.modelRegistry.invalidate();
      showSuccessToast({
        operation: "modelRegistry.upsert",
        title: model ? "Model updated" : "Model added",
        description: "The model registry has been updated.",
      });
      closeDialog();
    },
    onError: (error) =>
      form.setError("root.server", { message: error.message }),
  });

  const submit = (values: FormValues) => {
    const defaultParams = defaultParamsFromFields(values);
    const embeddingDetails = {
      dimensions: toNumber(values.embeddingDimensions),
      maxInputTokens: toNumber(values.embeddingMaxInputTokens),
    };
    const hasEmbeddingDetails = Object.values(embeddingDetails).some(
      (value) => value !== undefined,
    );

    upsert.mutate({
      projectId,
      id: model?.id,
      provider: values.provider,
      modelId: values.modelId,
      displayName: values.displayName,
      description: values.description.trim() || null,
      status: values.status,
      kinds: values.kinds,
      details:
        modelHasKind(values.kinds, "embedding") && hasEmbeddingDetails
          ? { embedding: embeddingDetails }
          : null,
      // What a kind does not have is not sent, so a field left over from a kind that was
      // switched off cannot be saved.
      contextWindow: isChat ? (toNumber(values.contextWindow) ?? null) : null,
      maxOutputTokens: isChat
        ? (toNumber(values.maxOutputTokens) ?? null)
        : null,
      capabilities: isChat ? capabilitiesFromStates(values) : {},
      defaultParams: isChat ? defaultParams : null,
      pricingModelId:
        values.pricingModelId === AUTOMATIC_PRICING
          ? null
          : values.pricingModelId,
    });
  };

  const rootError = form.formState.errors.root?.server?.message;

  return (
    <Dialog
      title={model ? "Edit model" : "Add model"}
      size="md"
      actions={[
        {
          label: model ? "Save changes" : "Add model",
          type: "submit",
          form: formId,
          loading: upsert.isPending,
          disabled: upsert.isPending,
        },
      ]}
    >
      <Dialog.Body separators="both">
        <Form
          id={formId}
          actions={[]}
          onSubmit={(event) => {
            event.stopPropagation();
            return form.handleSubmit(submit)(event);
          }}
        >
          <Form.InputField
            control={form.control}
            name="displayName"
            label="Display name"
            placeholder="e.g. GPT-4o"
          />
          <Form.InputField
            control={form.control}
            name="provider"
            label="Provider"
            description="Name of the LLM connection that runs this model."
            placeholder="e.g. openai"
          />
          <Form.InputField
            control={form.control}
            name="modelId"
            label="Model ID"
            description="The model name as the provider expects it."
            placeholder="e.g. gpt-4o"
          />
          <Form.InputField
            control={form.control}
            name="description"
            label="Description"
          />
          <Form.SelectInputField
            control={form.control}
            name="status"
            label="Status"
            placeholder="Select a status"
            options={REGISTRY_MODEL_STATUSES.map((status) => ({
              value: status,
              label: status === "active" ? "Active" : "Deprecated",
            }))}
          />
          <Form.Field
            control={form.control}
            name="kinds"
            label="Kinds"
            description="What the model serves. One model can serve several kinds: a text-adapter decision model also chats."
          >
            {(field) => (
              <MultiSelectTagInput
                id={field.id}
                value={field.value}
                onValueChange={field.onChange}
                options={MODEL_KINDS.map((kind) => ({
                  value: kind,
                  label: MODEL_KIND_LABELS[kind],
                }))}
                placeholder="Select kinds"
                searchPlaceholder="Search kinds"
                emptyMessage="No kind found"
                aria-describedby={field.inputDescribedById}
              />
            )}
          </Form.Field>
          {isEmbedding ? (
            <>
              <Form.InputField
                control={form.control}
                name="embeddingDimensions"
                label="Embedding dimensions"
                description="The length of the vectors the model returns."
                inputMode="numeric"
              />
              <Form.InputField
                control={form.control}
                name="embeddingMaxInputTokens"
                label="Max input tokens"
                inputMode="numeric"
              />
            </>
          ) : null}
          {isChat ? (
            <>
              <Form.InputField
                control={form.control}
                name="contextWindow"
                label="Context window (tokens)"
                inputMode="numeric"
              />
              <Form.InputField
                control={form.control}
                name="maxOutputTokens"
                label="Max output tokens"
                inputMode="numeric"
              />
              <p className="text-muted-foreground text-sm">
                {CAPABILITY_DESCRIPTION}
              </p>
              {CAPABILITY_KEYS.map((key) => (
                <Form.SelectInputField
                  key={key}
                  control={form.control}
                  name={key}
                  label={CAPABILITY_LABELS[key]}
                  placeholder="Select"
                  options={CAPABILITY_STATES.map((state) => ({
                    value: state,
                    label: CAPABILITY_STATE_LABELS[state],
                  }))}
                />
              ))}
              <Form.InputField
                control={form.control}
                name="temperature"
                label="Default temperature"
                inputMode="decimal"
              />
              <Form.InputField
                control={form.control}
                name="topP"
                label="Default top P"
                inputMode="decimal"
              />
              <Form.InputField
                control={form.control}
                name="maxTokens"
                label="Default max tokens"
                inputMode="numeric"
              />
              <Form.InputField
                control={form.control}
                name="maxReasoningTokens"
                label="Default max reasoning tokens"
                description="Token budget for model thinking. Use -1 to let the provider decide and 0 to turn it off. Which models support it depends on the provider."
                inputMode="numeric"
              />
              <Form.Field
                control={form.control}
                name="providerOptions"
                label="Provider options"
                description='Extra options sent to the provider, as a JSON object. For example {"reasoning_effort": "high"} sets the reasoning effort of OpenAI reasoning models. Check your provider&apos;s API reference for supported values.'
              >
                {(field) => (
                  <CodeMirrorEditor
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    mode="json"
                    lineNumbers={false}
                    minHeight={80}
                    placeholder='{"reasoning_effort": "high"}'
                  />
                )}
              </Form.Field>
            </>
          ) : null}
          <Form.Field
            control={form.control}
            name="pricingModelId"
            label="Pricing"
            description="The model definition that prices this model. Automatic uses the one that matches the model ID, as Langfuse does for a generation. Pick one to override it."
          >
            {(field) => (
              <ControlledSelectInput<string>
                id={field.id}
                openState={{ open: pricingOpen, onOpenChange: setPricingOpen }}
                value={selectedPricing}
                onValueChange={(option) => {
                  setSelectedPricing(option);
                  field.onChange(option.value);
                }}
                onBlur={field.onBlur}
                options={pricingOptions}
                placeholder="Select a model definition"
                search={{
                  placeholder: "Search model definitions",
                  value: pricingSearch,
                  onValueChange: (value) => {
                    setPricingSearch(value);
                    applyPricingQuery(value);
                  },
                }}
                loading={
                  pricingModels.isFetching
                    ? { message: "Searching model definitions" }
                    : undefined
                }
                aria-describedby={field.inputDescribedById}
              />
            )}
          </Form.Field>
          {rootError && (
            <p role="alert" className="text-destructive text-sm">
              {rootError}
            </p>
          )}
        </Form>
      </Dialog.Body>
    </Dialog>
  );
}
