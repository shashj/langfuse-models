import { useEffect, useMemo, useCallback, useRef, useState } from "react";

import useProjectIdFromURL from "@/src/hooks/useProjectIdFromURL";
import { api } from "@/src/utils/api";
import useLocalStorage from "@/src/components/useLocalStorage";
import {
  LLMAdapter,
  supportedModels,
  type ModelConfig,
  type ModelParams,
  type UIModelParams,
} from "@langfuse/shared";
import { type ModelParamsContext } from "@/src/components/ModelParameters";
import { useRegistryJudgeModels } from "@/src/features/model-registry/hooks/useRegistryJudgeModels";
import { getModelNameKey, getModelProviderKey } from "../storage/keys";
import { getEnabledModelParamState } from "@/src/utils/getFinalModelParams";
import { getDefaultAdapterParams } from "../utils/defaultAdapterParams";
import { buildPlaygroundModelParams } from "../utils/promptModelParams";

/** The models a connection lists: its own custom models, and the adapter's when it offers them. */
const getConnectionModels = (connection: {
  adapter: LLMAdapter;
  customModels: string[];
  withDefaultModels: boolean;
}) =>
  connection.withDefaultModels
    ? connection.customModels.concat(supportedModels[connection.adapter])
    : connection.customModels;

/**
 * The models to offer: the registry's when it is known, else the connection's. A deprecated
 * registry model is not offered for new use, but the one that is selected stays in the list so a
 * form that opens with it does not swap it for another model.
 */
function getOfferedModels({
  connectionModels,
  registryModels,
  selectedModel,
}: {
  connectionModels: string[];
  registryModels: string[] | undefined;
  selectedModel: string;
}) {
  if (!registryModels) return connectionModels;
  const keepsSelected =
    selectedModel &&
    connectionModels.includes(selectedModel) &&
    !registryModels.includes(selectedModel);
  return keepsSelected ? [...registryModels, selectedModel] : registryModels;
}

type PromptConfigModel = {
  selectionKey?: string;
  provider?: string;
  model: string;
  /** Parameters the prompt sets. Applied together with the model. */
  params?: ModelConfig;
};

type UseModelParamsOptions = {
  promptConfigModel?: PromptConfigModel | null;
  initialModel?: ModelParams;
};

/**
 * Hook for managing model parameters with window isolation support
 * Supports both single-window and multi-window scenarios through window-specific localStorage keys
 *
 * @param windowId - Optional window identifier for state isolation. Defaults to "default" for backward compatibility
 * @returns Object with model parameters state and management functions
 */
export const useModelParams = (
  windowId?: string,
  options?: UseModelParamsOptions,
) => {
  const [modelParams, setModelParams] = useState<UIModelParams>(() => {
    const initialModel = options?.initialModel;
    return {
      ...getDefaultAdapterParams(initialModel?.adapter ?? LLMAdapter.OpenAI),
      ...getEnabledModelParamState(initialModel ?? {}),
      provider: { value: initialModel?.provider ?? "", enabled: true },
      model: { value: initialModel?.model ?? "", enabled: true },
    };
  });

  // Set initial model params
  const projectId = useProjectIdFromURL();
  const availableLLMApiKeys = api.llmApiKey.effective.useQuery(
    {
      projectId: projectId as string,
    },
    { enabled: Boolean(projectId) },
  );
  // The models offered are the registry's, once it has loaded. Without access to the registry the
  // connections' own lists are offered.
  const { models: registryModels, isPending: registryPending } =
    useRegistryJudgeModels(projectId as string, "chat");
  const hasLoadedLlmConnections =
    availableLLMApiKeys.data !== undefined && !registryPending;

  // Generate window-specific localStorage keys
  const modelNameKey = getModelNameKey(windowId ?? "");
  const modelProviderKey = getModelProviderKey(windowId ?? "");

  const [persistedModelName, setPersistedModelName] = useLocalStorage<
    string | null
  >(modelNameKey, null);

  const [persistedModelProvider, setPersistedModelProvider] = useLocalStorage<
    string | null
  >(modelProviderKey, null);

  const availableProviders = useMemo(() => {
    const adapter = availableLLMApiKeys.data?.data ?? [];

    return adapter.map((key) => key.provider) ?? [];
  }, [availableLLMApiKeys.data?.data]);

  const selectedProviderApiKey = availableLLMApiKeys.data?.data.find(
    (key) => key.provider === modelParams.provider.value,
  );

  const promptConfigSelectionKey = options?.promptConfigModel?.selectionKey;
  const promptConfigProvider = options?.promptConfigModel?.provider;
  const promptConfigModel = options?.promptConfigModel?.model;
  const resolvedPromptConfigProvider = useMemo(() => {
    if (!promptConfigModel) return undefined;

    const apiKeys = availableLLMApiKeys.data?.data ?? [];
    const matchingApiKey = promptConfigProvider
      ? (apiKeys.find(({ provider }) => provider === promptConfigProvider) ??
        apiKeys.find(({ adapter }) => adapter === promptConfigProvider))
      : apiKeys.find(({ adapter, customModels, withDefaultModels }) =>
          (withDefaultModels
            ? customModels.concat(supportedModels[adapter])
            : customModels
          ).includes(promptConfigModel),
        );

    return matchingApiKey?.provider;
  }, [availableLLMApiKeys.data?.data, promptConfigModel, promptConfigProvider]);

  const promptConfigParams = options?.promptConfigModel?.params;
  const promptConfigAdapter = useMemo(
    () =>
      availableLLMApiKeys.data?.data.find(
        ({ provider }) => provider === resolvedPromptConfigProvider,
      )?.adapter,
    [availableLLMApiKeys.data?.data, resolvedPromptConfigProvider],
  );

  const providerModelCombinations = useMemo(() => {
    const registryByProvider = new Map(registryModels?.providerGroups);
    return (availableLLMApiKeys.data?.data ?? []).flatMap((connection) =>
      (
        registryByProvider.get(connection.provider) ??
        getConnectionModels(connection)
      ).map((model) => `${connection.provider}: ${model}`),
    );
  }, [availableLLMApiKeys.data?.data, registryModels]);

  const promptConfigProviderModelCombination =
    resolvedPromptConfigProvider && promptConfigModel
      ? `${resolvedPromptConfigProvider}: ${promptConfigModel}`
      : undefined;

  const offeredCombinations =
    promptConfigProviderModelCombination &&
    !providerModelCombinations.includes(promptConfigProviderModelCombination)
      ? [...providerModelCombinations, promptConfigProviderModelCombination]
      : providerModelCombinations;

  const selectedModelValue = modelParams.model.value;
  const availableModels = useMemo(() => {
    if (!selectedProviderApiKey) return [];

    const connectionModels = getConnectionModels(selectedProviderApiKey);
    const registryProviderModels = new Map(registryModels?.providerGroups).get(
      selectedProviderApiKey.provider,
    );
    const baseModels = getOfferedModels({
      connectionModels,
      registryModels: registryProviderModels,
      selectedModel: selectedModelValue,
    });

    const shouldAddModelFromPromptConfig =
      resolvedPromptConfigProvider === selectedProviderApiKey.provider &&
      promptConfigModel &&
      !baseModels.includes(promptConfigModel);

    return shouldAddModelFromPromptConfig
      ? [...baseModels, promptConfigModel]
      : baseModels;
  }, [
    promptConfigModel,
    resolvedPromptConfigProvider,
    selectedProviderApiKey,
    registryModels,
    selectedModelValue,
  ]);

  const updateModelParamValue = useCallback<
    ModelParamsContext["updateModelParamValue"]
  >(
    (key, value) => {
      setModelParams((prev) => ({
        ...prev,
        [key]: { ...prev[key], value },
      }));

      if (value && key === "model") {
        setPersistedModelName(String(value));
      }
      if (value && key === "provider") {
        setPersistedModelProvider(String(value));
      }
    },
    [setPersistedModelName, setPersistedModelProvider, setModelParams],
  );

  const setModelParamEnabled: ModelParamsContext["setModelParamEnabled"] = (
    key,
    enabled,
  ) => {
    setModelParams((prev) => {
      const updated = {
        ...prev,
        [key]: { ...prev[key], enabled },
      };

      // For Anthropic models, temperature and top_p are mutually exclusive
      // When enabling one, disable the other
      if (updated.adapter.value === LLMAdapter.Anthropic && enabled) {
        if (key === "temperature" && prev.top_p.enabled) {
          updated.top_p = { ...prev.top_p, enabled: false };
        } else if (key === "top_p" && prev.temperature.enabled) {
          updated.temperature = { ...prev.temperature, enabled: false };
        }
      }

      return updated;
    });
  };

  // Set default provider and model
  useEffect(() => {
    if (
      availableProviders.length > 0 &&
      (!modelParams.provider.value ||
        !availableProviders.includes(modelParams.provider.value))
    ) {
      // fall back to a valid provider whenever the cached value is missing or no longer available (e.g. after switching projects)
      if (
        persistedModelProvider &&
        availableProviders.includes(persistedModelProvider)
      ) {
        updateModelParamValue("provider", persistedModelProvider);
      } else {
        updateModelParamValue("provider", availableProviders[0]);
      }
    }
  }, [
    availableProviders,
    modelParams.provider.value,
    updateModelParamValue,
    persistedModelProvider,
  ]);

  useEffect(() => {
    if (!hasLoadedLlmConnections) return;

    if (
      !modelParams.model.value ||
      !availableModels.includes(modelParams.model.value)
    ) {
      if (persistedModelName && availableModels.includes(persistedModelName)) {
        updateModelParamValue("model", persistedModelName);
      } else {
        updateModelParamValue("model", availableModels[0]);
      }
    }
  }, [
    hasLoadedLlmConnections,
    availableModels,
    modelParams.model.value,
    updateModelParamValue,
    persistedModelName,
  ]);

  // The selection whose model was last applied together with the connection's adapter.
  const appliedSelectionKey = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (
      !promptConfigSelectionKey ||
      !resolvedPromptConfigProvider ||
      !promptConfigModel
    ) {
      return;
    }

    // A model that is picked brings the connection's adapter and the full adapter defaults with
    // it, and its own params on top, enabled. A model that sets none starts from the defaults as
    // well, so that the params of the model picked before do not carry over to it. The adapter
    // effect below resets the params whenever the adapter changes, so the adapter has to match
    // from the start. Params the user changes afterwards stay: the same selection is not applied
    // again.
    const hasParams =
      promptConfigParams && Object.keys(promptConfigParams).length > 0;
    const isNewSelection =
      appliedSelectionKey.current !== promptConfigSelectionKey;
    if (promptConfigAdapter && (hasParams || isNewSelection)) {
      appliedSelectionKey.current = promptConfigSelectionKey;
      setModelParams((prev) => ({
        ...prev,
        ...buildPlaygroundModelParams(
          {
            provider: resolvedPromptConfigProvider,
            model: promptConfigModel,
            params: promptConfigParams ?? {},
          },
          promptConfigAdapter,
        ),
      }));
      return;
    }

    setModelParams((prev) => ({
      ...prev,
      provider: { value: resolvedPromptConfigProvider, enabled: true },
      model: { value: promptConfigModel, enabled: true },
    }));
  }, [
    promptConfigSelectionKey,
    promptConfigModel,
    resolvedPromptConfigProvider,
    promptConfigAdapter,
    promptConfigParams,
  ]);

  // Update adapter, max temperature, temperature, max_tokens, top_p when provider changes
  useEffect(() => {
    if (
      selectedProviderApiKey?.adapter &&
      selectedProviderApiKey.adapter !== modelParams.adapter.value
    ) {
      setModelParams((prev) => ({
        ...prev,
        adapter: {
          value: selectedProviderApiKey.adapter,
          enabled: true,
        },
        maxTemperature: {
          value: getDefaultAdapterParams(selectedProviderApiKey.adapter)
            .maxTemperature.value,
          enabled: getDefaultAdapterParams(selectedProviderApiKey.adapter)
            .maxTemperature.enabled,
        },
        temperature: {
          value: Math.min(
            prev.temperature.value,
            getDefaultAdapterParams(selectedProviderApiKey.adapter)
              .maxTemperature.value,
          ),
          enabled: getDefaultAdapterParams(selectedProviderApiKey.adapter)
            .temperature.enabled,
        },
        max_tokens: {
          value: getDefaultAdapterParams(selectedProviderApiKey.adapter)
            .max_tokens.value,
          enabled: getDefaultAdapterParams(selectedProviderApiKey.adapter)
            .max_tokens.enabled,
        },
        top_p: {
          value: getDefaultAdapterParams(selectedProviderApiKey.adapter).top_p
            .value,
          enabled: getDefaultAdapterParams(selectedProviderApiKey.adapter).top_p
            .enabled,
        },
      }));
    }
  }, [modelParams.adapter.value, selectedProviderApiKey?.adapter]);

  return {
    modelParams,
    setModelParams,
    availableProviders,
    availableModels,
    updateModelParamValue,
    setModelParamEnabled,
    providerModelCombinations: offeredCombinations,
  };
};
