import { useState } from "react";
import {
  DECISION_MODEL_CONNECTIONS_HINT,
  isAllowedDecisionModel,
  isTextAdapterDecisionModel,
  unsupportedDecisionModelMessage,
} from "@langfuse/shared";

import { Button } from "@/src/components/ui/button";
import { PopoverTrigger } from "@/src/components/ui/popover";
import {
  JudgeModelPicker,
  JudgeModelPickerTrigger,
} from "@/src/features/evals/v2/components/Evaluators/JudgeModelPicker/JudgeModelPicker";
import { decisionModelsByProvider } from "@/src/features/evals/v2/fns/evaluators/decisionModelsByProvider";
import { preferredDecisionModel } from "@/src/features/evals/v2/fns/evaluators/preferredDecisionModel";
import { useEvaluatorSetupStore } from "@/src/features/evals/v2/store/evaluatorSetupStore/EvaluatorSetupStoreProvider";
import { FollowRegistryModelSwitch } from "@/src/features/model-registry/components/FollowRegistryModelSwitch";
import { RegistryModelBadgeTrigger } from "@/src/features/model-registry/components/RegistryModelBadgeTrigger";
import { RegistryModelPopover } from "@/src/features/model-registry/components/RegistryModelPopover";
import { useRegistryModelMatch } from "@/src/features/model-registry/hooks/useRegistryModelMatches";
import { useRegistryJudgeModels } from "@/src/features/model-registry/hooks/useRegistryJudgeModels";
import { onlyRegistryModels } from "@/src/features/model-registry/registryJudgeModels";
import { api } from "@/src/utils/api";

/**
 * Same content-width model menu as an LLM-as-a-judge, limited to decision
 * models. No project default and no sampling parameters.
 */
export function DecisionModelSelector({
  projectId,
  onConfigureProviders,
}: {
  projectId: string;
  onConfigureProviders: () => void;
}) {
  const [open, setOpen] = useState(false);
  const selectedModel = useEvaluatorSetupStore((state) => state.selectedModel);
  const registryModelId = useEvaluatorSetupStore(
    (state) => state.registryModelId,
  );
  const selectModel = useEvaluatorSetupStore(
    (state) => state.actions.selectModel,
  );
  const followModel = useEvaluatorSetupStore(
    (state) => state.actions.followRegistryModel,
  );
  const stopFollowingModel = useEvaluatorSetupStore(
    (state) => state.actions.stopFollowingRegistryModel,
  );
  const utils = api.useUtils();
  const connections = api.llmApiKey.effective.useQuery({
    projectId,
    includeDecisionModels: true,
  });

  // The registry decides which decision models are offered; the allowlist still decides which
  // ones a connection can run. Without registry access the allowlist alone is the list.
  const { models: registryModels } = useRegistryJudgeModels(
    projectId,
    "decision",
  );
  const registryGroups = registryModels?.providerGroups ?? null;
  const rows = connections.data?.data ?? [];
  const modelsByProvider = new Map(
    onlyRegistryModels(
      Array.from(decisionModelsByProvider(rows)),
      registryGroups,
    ),
  );

  const selectedConnection = rows.find(
    (connection) => connection.provider === selectedModel?.provider,
  );
  // A saved TypeSafe version can outlive the connection's current list. An
  // OpenAI or Google model outside the decision-model list must not be offered again.
  const selectedIsAllowed =
    selectedModel != null &&
    (selectedConnection == null ||
      isAllowedDecisionModel(selectedConnection.adapter, selectedModel.model));
  if (selectedModel && selectedIsAllowed) {
    const listed = modelsByProvider.get(selectedModel.provider) ?? [];
    if (!listed.includes(selectedModel.model)) {
      modelsByProvider.set(selectedModel.provider, [
        ...listed,
        selectedModel.model,
      ]);
    }
  }

  const providerGroups = Array.from(modelsByProvider.entries()).sort(
    (left, right) =>
      Number(right[1].some(isTextAdapterDecisionModel)) -
      Number(left[1].some(isTextAdapterDecisionModel)),
  );
  const unsupportedMessage =
    selectedModel != null && selectedConnection != null && !selectedIsAllowed
      ? (unsupportedDecisionModelMessage(
          selectedConnection.adapter,
          selectedModel.model,
        ) ??
        `Connection "${selectedConnection.provider}" is not a decision-model connection. Use ${DECISION_MODEL_CONNECTIONS_HINT}.`)
      : null;
  // Shown until the user picks a model. The store stays untouched.
  const displayedModel =
    selectedModel ?? preferredDecisionModel(rows, registryGroups);

  // Whether the model the evaluator will use is a registry model, and what its entry sets.
  const registryMatch = useRegistryModelMatch({
    projectId,
    provider: displayedModel?.provider,
    model: displayedModel?.model ?? "",
  });

  // The entry the model is, for following it. An evaluator that already follows one keeps the
  // switch even when the registry has since changed which entry the model names.
  const followableEntry =
    registryMatch &&
    (registryMatch.state === "registry" || registryMatch.state === "deprecated")
      ? registryMatch.entry
      : null;
  const followRegistryModel = async (follow: boolean) => {
    if (!follow) {
      stopFollowingModel();
      return;
    }
    if (!followableEntry) return;
    const entry = await utils.modelRegistry.getById
      .fetch({ projectId, id: followableEntry.id })
      .catch(() => null);
    if (!entry) return;
    followModel(
      { provider: entry.provider, model: entry.modelId },
      {},
      entry.id,
    );
  };

  if (
    connections.isSuccess &&
    providerGroups.length === 0 &&
    selectedModel == null
  ) {
    const label = "Add an OpenAI, Google AI Studio or TypeSafe connection";
    return (
      <Button
        type="button"
        variant="outline"
        className="max-w-full min-w-0"
        onClick={onConfigureProviders}
      >
        <span className="truncate" title={label}>
          {label}
        </span>
      </Button>
    );
  }

  return (
    <div className="flex w-fit max-w-full flex-col items-start gap-1.5">
      <JudgeModelPicker
        purpose="decision"
        open={open}
        onOpenChange={setOpen}
        providerGroups={providerGroups}
        selectedModel={displayedModel}
        onSelect={selectModel}
        onConfigureProviders={onConfigureProviders}
      >
        <PopoverTrigger asChild>
          <JudgeModelPickerTrigger
            mode="custom"
            selectedModel={displayedModel}
            disabled={false}
          />
        </PopoverTrigger>
      </JudgeModelPicker>
      {registryMatch && displayedModel ? (
        <RegistryModelPopover
          projectId={projectId}
          match={registryMatch}
          modelName={displayedModel.model}
        >
          <PopoverTrigger asChild>
            <RegistryModelBadgeTrigger
              match={registryMatch}
              modelName={displayedModel.model}
            />
          </PopoverTrigger>
        </RegistryModelPopover>
      ) : null}
      {followableEntry || registryModelId ? (
        <FollowRegistryModelSwitch
          displayName={followableEntry?.displayName ?? "its registry model"}
          withParameters={false}
          checked={registryModelId !== null}
          disabled={!followableEntry && registryModelId === null}
          onCheckedChange={followRegistryModel}
        />
      ) : null}
      {unsupportedMessage ? (
        <p className="text-destructive text-xs">{unsupportedMessage}</p>
      ) : null}
    </div>
  );
}
