import {
  ZodModelConfig,
  type ModelConfig,
  type Prompt,
  type UIModelParams,
} from "@langfuse/shared";

/** Select value meaning "this prompt version has no model". */
export const NO_MODEL = "none";

/** The model-related fields of the prompt form. Numbers stay text while editing. */
export type PromptModelFormValues = {
  registryModelId?: string;
  modelTemperature?: string;
  modelTopP?: string;
  modelMaxTokens?: string;
};

const toText = (value: number | undefined) =>
  value === undefined ? "" : String(value);

/** Initial form values for the model fields of `prompt`, or empty for a new prompt. */
export function modelFormDefaults(
  prompt?: Pick<Prompt, "registryModelId" | "modelParams"> | null,
): Required<PromptModelFormValues> {
  const params = ZodModelConfig.safeParse(prompt?.modelParams ?? {});
  const parsed = params.success ? params.data : {};

  return {
    registryModelId: prompt?.registryModelId ?? NO_MODEL,
    modelTemperature: toText(parsed.temperature),
    modelTopP: toText(parsed.top_p),
    modelMaxTokens: toText(parsed.max_tokens),
  };
}

/**
 * Params a version can carry that the form has no field for. They are kept as they are when a new
 * version is made from one that sets them, instead of being dropped without a word.
 */
export type UnexposedModelParams = Pick<
  ModelConfig,
  "maxReasoningTokens" | "providerOptions"
>;

/** The params of a stored version that the form has no field for. */
export function unexposedModelParams(
  modelParams: unknown,
): UnexposedModelParams {
  const parsed = ZodModelConfig.safeParse(modelParams ?? {});
  if (!parsed.success) return {};
  const { maxReasoningTokens, providerOptions } = parsed.data;
  return {
    ...(maxReasoningTokens !== undefined ? { maxReasoningTokens } : {}),
    ...(providerOptions !== undefined ? { providerOptions } : {}),
  };
}

/** The params the playground had enabled that the form has no field for. */
export function unexposedPlaygroundParams(
  params: Partial<UIModelParams> | undefined,
): UnexposedModelParams {
  const maxReasoningTokens = params?.maxReasoningTokens;
  const providerOptions = params?.providerOptions;
  return {
    ...(maxReasoningTokens?.enabled
      ? { maxReasoningTokens: maxReasoningTokens.value }
      : {}),
    ...(providerOptions?.enabled
      ? { providerOptions: providerOptions.value }
      : {}),
  };
}

/**
 * The `registryModelId` and `modelParams` the create mutation expects. `unexposed` are the params
 * without a form field, sent along with the ones typed in.
 */
export function modelSubmitValues(
  values: PromptModelFormValues,
  unexposed: UnexposedModelParams = {},
) {
  const registryModelId =
    !values.registryModelId || values.registryModelId === NO_MODEL
      ? null
      : values.registryModelId;
  if (!registryModelId) return { registryModelId: null, modelParams: null };

  const toNumber = (text?: string) =>
    text && text.trim() !== "" ? Number(text) : undefined;
  const params = {
    temperature: toNumber(values.modelTemperature),
    top_p: toNumber(values.modelTopP),
    max_tokens: toNumber(values.modelMaxTokens),
    ...unexposed,
  };
  const hasParams = Object.values(params).some((value) => value !== undefined);

  return { registryModelId, modelParams: hasParams ? params : null };
}

/**
 * Form values for a prompt saved from the playground: the registry model the
 * playground was set to and the params it had enabled. Null when the
 * playground's model is not in the registry.
 */
export function modelFormValuesFromPlayground(
  cache:
    | {
        registryModelId?: string | null;
        modelParams?: Partial<UIModelParams>;
      }
    | null
    | undefined,
): Required<PromptModelFormValues> | null {
  if (!cache?.registryModelId) return null;

  const params = cache.modelParams;
  const enabledValue = (param?: { value: number; enabled: boolean }) =>
    param?.enabled ? param.value : undefined;

  return {
    registryModelId: cache.registryModelId,
    modelTemperature: toText(enabledValue(params?.temperature)),
    modelTopP: toText(enabledValue(params?.top_p)),
    modelMaxTokens: toText(enabledValue(params?.max_tokens)),
  };
}
