import { useMemo, useState } from "react";
import { useFormContext } from "react-hook-form";

import { ControlledSelectInput } from "@/src/components/design-system/fields/ControlledSelectInput/ControlledSelectInput";
import { Form } from "@/src/components/design-system/Form/Form";
import { useDebounce } from "@/src/hooks/useDebounce";
import { api } from "@/src/utils/api";
import { NO_MODEL, type PromptModelFormValues } from "./promptModelFormValues";
import { promptModelOptions } from "./promptModelOptions";

/**
 * PromptModelFields picks the registry model a prompt version runs on and overrides its default
 * parameters. The list is searched on the server, so a large registry stays reachable.
 */
export function PromptModelFields({ projectId }: { projectId: string }) {
  const { control, watch } = useFormContext<PromptModelFormValues>();
  const selectedId = watch("registryModelId") ?? NO_MODEL;
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const applyQuery = useDebounce(setQuery, 300);

  const registry = api.modelRegistry.getAll.useQuery(
    {
      projectId,
      searchString: query,
      // A prompt and an experiment run on chat models.
      kind: "chat",
      page: 0,
      limit: 100,
      includePricing: false,
    },
    { refetchOnWindowFocus: false },
  );
  // The chosen model is read on its own: it may not be on the page that is listed, and its
  // default parameters are what the fields below show as placeholders.
  const selected = api.modelRegistry.getById.useQuery(
    { projectId, id: selectedId },
    {
      enabled: selectedId !== NO_MODEL,
      refetchOnWindowFocus: false,
      retry: false,
    },
  ).data;

  const options = useMemo(
    () => promptModelOptions(registry.data?.models ?? [], query),
    [registry.data, query],
  );
  // The registry may be loading or unreadable. The current selection must stay a valid value so
  // that saving does not drop it.
  const selectedLabel = getSelectedLabel(selectedId, selected);

  const defaults = selected?.defaultParams;

  return (
    <div className="flex flex-col gap-4">
      <Form.Field
        control={control}
        name="registryModelId"
        label="Model"
        description="The model this prompt version is meant to run on. Manage models on the Models page."
      >
        {(field) => (
          <ControlledSelectInput<string>
            id={field.id}
            openState={{ open, onOpenChange: setOpen }}
            value={{ value: field.value ?? NO_MODEL, label: selectedLabel }}
            onValueChange={(option) => field.onChange(option.value)}
            onBlur={field.onBlur}
            options={options}
            placeholder="Select a model"
            search={{
              placeholder: "Search models",
              value: search,
              onValueChange: (next) => {
                setSearch(next);
                applyQuery(next);
              },
            }}
            loading={
              registry.isFetching ? { message: "Searching models" } : undefined
            }
            aria-describedby={field.inputDescribedById}
          />
        )}
      </Form.Field>
      {selectedId !== NO_MODEL && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Form.InputField
            control={control}
            name="modelTemperature"
            label="Temperature"
            placeholder={
              defaults?.temperature !== undefined
                ? `Default ${defaults.temperature}`
                : "Model default"
            }
            inputMode="decimal"
          />
          <Form.InputField
            control={control}
            name="modelTopP"
            label="Top P"
            placeholder={
              defaults?.top_p !== undefined
                ? `Default ${defaults.top_p}`
                : "Model default"
            }
            inputMode="decimal"
          />
          <Form.InputField
            control={control}
            name="modelMaxTokens"
            label="Max tokens"
            placeholder={
              defaults?.max_tokens !== undefined
                ? `Default ${defaults.max_tokens}`
                : "Model default"
            }
            inputMode="numeric"
          />
        </div>
      )}
    </div>
  );
}

function getSelectedLabel(
  selectedId: string,
  selected: { displayName: string; provider: string } | undefined,
) {
  if (selectedId === NO_MODEL) return "No model";
  return selected
    ? `${selected.displayName} (${selected.provider})`
    : "Current model";
}
