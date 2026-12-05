import type { LLMAdapter } from "@langfuse/shared";
import { useState } from "react";
import { useShallow } from "zustand/react/shallow";

import { PopoverTrigger } from "@/src/components/ui/popover";
import {
  JudgeModelPicker,
  JudgeModelPickerTrigger,
} from "@/src/features/evals/v2/components/Evaluators/JudgeModelPicker/JudgeModelPicker";
import { JudgeModelConfigurationDialog } from "@/src/features/evals/v2/components/Evaluators/JudgeModelConfigurationDialog/JudgeModelConfigurationDialog";
import type { ProjectDefaultModelConfig } from "@/src/features/evals/v2/types/ProjectDefaultModelConfig";
import {
  isJudgeModelAvailable,
  type JudgeModel,
} from "@/src/features/evals/v2/judgeModel";
import {
  useEvaluatorSetupStore,
  useEvaluatorSetupStoreApi,
} from "@/src/features/evals/v2/store/evaluatorSetupStore/EvaluatorSetupStoreProvider";
import { useEvalOnboardingAnalytics } from "@/src/features/evals/v2/contexts/EvalOnboardingAnalyticsProvider";
import { registryEntryToJudgeSelection } from "@/src/features/evals/v2/fns/evaluators/registryEntryToJudgeSelection";
import { FollowRegistryModelSwitch } from "@/src/features/model-registry/components/FollowRegistryModelSwitch";
import { RegistryParamDifferences } from "@/src/features/model-registry/components/RegistryParamDifferences";
import { RegistryModelBadgeTrigger } from "@/src/features/model-registry/components/RegistryModelBadgeTrigger";
import { RegistryModelPopover } from "@/src/features/model-registry/components/RegistryModelPopover";
import { useRegistryModelMatch } from "@/src/features/model-registry/hooks/useRegistryModelMatches";
import { useRegistryJudgeModels } from "@/src/features/model-registry/hooks/useRegistryJudgeModels";
import { describeParams } from "@/src/features/model-registry/paramDifferences";
import { useRegistryParamDifferences } from "@/src/features/model-registry/hooks/useRegistryParamDifferences";
import { api } from "@/src/utils/api";

export function ModelSelector({
  projectId,
  defaultModel,
  providerGroups,
  providerAdapters,
  connectionsPending,
  canSetProjectDefault,
  onConfigureProviders,
  onSetProjectDefault,
}: {
  projectId: string;
  defaultModel: JudgeModel | null;
  providerGroups: Array<[string, string[]]>;
  providerAdapters: Record<string, LLMAdapter>;
  connectionsPending: boolean;
  canSetProjectDefault: boolean;
  onConfigureProviders: () => void;
  onSetProjectDefault: (model: ProjectDefaultModelConfig) => void;
}) {
  const [configurationOpen, setConfigurationOpen] = useState(false);
  const utils = api.useUtils();
  // The picker lists the registry's models. Whether the selected model's connection exists is
  // still read from the connections, so a deprecated model in use is not reported as missing.
  const { models: registryModels } = useRegistryJudgeModels(projectId, "chat");
  const onboardingAnalytics = useEvalOnboardingAnalytics();
  const trackModelChange = (modelMode: "default" | "custom") => {
    onboardingAnalytics?.track("eval:onboarding_model_changed", { modelMode });
    onboardingAnalytics?.completeStep({
      stepName: "model_selected",
      modelMode,
    });
  };
  const store = useEvaluatorSetupStoreApi();
  // A newly chosen model starts from its registry entry's default parameters. The registry has
  // an entry for every model a connection offers, so there is nothing else to pick.
  const applyRegistryDefaults = async (model: JudgeModel) => {
    const entry = await utils.modelRegistry.resolve
      .fetch({ projectId, provider: model.provider, modelId: model.model })
      .catch(() => null);
    if (!entry) return;
    const current = store.getState().selectedModel;
    if (current?.provider !== model.provider || current.model !== model.model) {
      return;
    }
    const selection = registryEntryToJudgeSelection(entry);
    store
      .getState()
      .actions.configureModel(selection.model, selection.modelParams);
  };
  const state = useEvaluatorSetupStore(
    useShallow((state) => ({
      open: state.modelPickerOpen,
      mode: state.modelMode,
      selectedModel: state.selectedModel,
      modelParams: state.modelParams,
      registryModelId: state.registryModelId,
      actions: state.actions,
    })),
  );
  // How the copied parameters differ from the registry entry for the selected model. Only a
  // custom model is a copy; the project default model is read when the evaluator runs.
  const paramDifferences = useRegistryParamDifferences({
    projectId,
    provider:
      state.mode === "custom" ? (state.selectedModel?.provider ?? "") : "",
    model: state.mode === "custom" ? (state.selectedModel?.model ?? "") : "",
    modelParams: state.modelParams,
  });
  const selectedAdapter = state.selectedModel
    ? providerAdapters[state.selectedModel.provider]
    : undefined;
  const selectedConfig =
    state.selectedModel && selectedAdapter
      ? {
          ...state.selectedModel,
          adapter: selectedAdapter,
          modelParams: state.modelParams ?? {},
        }
      : null;
  const effectiveModel =
    state.mode === "default" ? defaultModel : state.selectedModel;
  // Whether the model the evaluator will run is a registry model, and what its entry sets.
  const registryMatch = useRegistryModelMatch({
    projectId,
    provider: effectiveModel?.provider,
    model: effectiveModel?.model ?? "",
  });
  // The entry the selected model is, for following it. An evaluator that already follows one keeps
  // the switch even when the registry has since changed which entry the model names.
  const followableEntry =
    state.mode === "custom" &&
    registryMatch &&
    (registryMatch.state === "registry" || registryMatch.state === "deprecated")
      ? registryMatch.entry
      : null;
  // The entry the evaluator follows, as it is now: the parameters of its own copy may be older.
  const followedEntry = api.modelRegistry.getById.useQuery(
    { projectId, id: state.registryModelId as string },
    {
      enabled: Boolean(state.registryModelId),
      refetchOnWindowFocus: false,
      retry: false,
    },
  ).data;
  const followRegistryModel = async (follow: boolean) => {
    if (!follow) {
      state.actions.stopFollowingRegistryModel();
      return;
    }
    if (!followableEntry || !state.selectedModel) return;
    const entry = await utils.modelRegistry.getById
      .fetch({ projectId, id: followableEntry.id })
      .catch(() => null);
    if (!entry) return;
    const selection = registryEntryToJudgeSelection(entry);
    state.actions.followRegistryModel(
      selection.model,
      selection.modelParams,
      entry.id,
    );
  };
  const modelAvailability =
    !connectionsPending &&
    effectiveModel &&
    !isJudgeModelAvailable(effectiveModel, providerGroups)
      ? "missing"
      : "available";

  return (
    <div className="flex flex-col gap-3">
      <JudgeModelPicker
        open={state.open}
        onOpenChange={(open) => {
          if (open && !state.open) {
            onboardingAnalytics?.track(
              "eval:onboarding_model_picker_opened",
              {},
            );
          }
          state.actions.setModelPickerOpen(open);
        }}
        mode={state.mode}
        defaultModel={defaultModel}
        providerGroups={registryModels?.providerGroups ?? providerGroups}
        modelLabel={registryModels?.modelLabel}
        selectedModel={state.selectedModel}
        onModeChange={(mode) => {
          const hasChanged = mode !== state.mode;
          state.actions.setModelMode(mode);
          if (hasChanged) trackModelChange(mode);
        }}
        onSelectCustom={(model) => {
          const changed =
            state.selectedModel?.provider !== model.provider ||
            state.selectedModel.model !== model.model;
          state.actions.selectModel(model);
          trackModelChange("custom");
          if (changed) applyRegistryDefaults(model);
        }}
        onConfigureProviders={onConfigureProviders}
        onConfigureModel={() => setConfigurationOpen(true)}
        hasModelConfiguration={
          state.mode === "custom" &&
          Object.keys(state.modelParams ?? {}).length > 0
        }
        canSetProjectDefault={canSetProjectDefault}
        onSetProjectDefault={() => {
          if (selectedConfig) onSetProjectDefault(selectedConfig);
        }}
      >
        <PopoverTrigger asChild>
          <JudgeModelPickerTrigger
            mode={state.mode}
            defaultModel={defaultModel}
            selectedModel={state.selectedModel}
            modelAvailability={modelAvailability}
            disabled={false}
          />
        </PopoverTrigger>
      </JudgeModelPicker>
      {registryMatch && effectiveModel ? (
        <RegistryModelPopover
          projectId={projectId}
          match={registryMatch}
          modelName={effectiveModel.model}
        >
          <PopoverTrigger asChild>
            <RegistryModelBadgeTrigger
              match={registryMatch}
              modelName={effectiveModel.model}
            />
          </PopoverTrigger>
        </RegistryModelPopover>
      ) : null}
      {followableEntry || state.registryModelId ? (
        <FollowRegistryModelSwitch
          displayName={
            followedEntry?.displayName ??
            followableEntry?.displayName ??
            "its registry model"
          }
          currentParams={
            followedEntry
              ? describeParams(followedEntry.defaultParams)
              : undefined
          }
          checked={state.registryModelId !== null}
          disabled={!followableEntry && state.registryModelId === null}
          onCheckedChange={followRegistryModel}
        />
      ) : null}
      {paramDifferences && state.selectedModel && !state.registryModelId ? (
        <RegistryParamDifferences
          displayName={paramDifferences.displayName}
          differences={paramDifferences.differences}
          onUseRegistryDefaults={() =>
            state.selectedModel &&
            state.actions.configureModel(
              state.selectedModel,
              paramDifferences.defaults,
            )
          }
        />
      ) : null}
      {selectedConfig ? (
        <JudgeModelConfigurationDialog
          open={configurationOpen}
          projectId={projectId}
          initialModel={selectedConfig}
          onOpenChange={setConfigurationOpen}
          onSave={(model) => {
            state.actions.configureModel(model, model.modelParams);
          }}
        />
      ) : null}
    </div>
  );
}
