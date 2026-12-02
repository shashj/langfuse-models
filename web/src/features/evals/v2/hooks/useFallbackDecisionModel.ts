import { preferredDecisionModel } from "@/src/features/evals/v2/fns/evaluators/preferredDecisionModel";
import { useRegistryJudgeModels } from "@/src/features/model-registry/hooks/useRegistryJudgeModels";
import { api } from "@/src/utils/api";

/**
 * The decision model to show and save when the user has not chosen one yet: the first decision
 * model a connection offers that the registry offers too. Null while the registry loads, so a
 * model the registry no longer offers is never saved for a moment.
 */
export function useFallbackDecisionModel(projectId: string, enabled: boolean) {
  const connections = api.llmApiKey.effective.useQuery(
    { projectId, includeDecisionModels: true },
    { enabled },
  );
  const { models: registryModels, isPending } = useRegistryJudgeModels(
    projectId,
    "decision",
  );
  if (isPending) return null;
  return preferredDecisionModel(
    connections.data?.data ?? [],
    registryModels?.providerGroups ?? null,
  );
}
