import { useMemo } from "react";

import {
  groupRegistryJudgeModels,
  judgeModelLabelKey,
} from "@/src/features/model-registry/registryJudgeModels";
import { useHasProjectAccess } from "@/src/features/rbac/utils/checkProjectAccess";
import { api } from "@/src/utils/api";

/**
 * The models a judge model picker lists, taken from the project's registry: active entries that a
 * connection can run, grouped by provider. Null while loading, and for someone who cannot read the
 * registry, so the caller falls back to the connections' own lists.
 */
export function useRegistryJudgeModels(projectId: string) {
  const canReadModels = useHasProjectAccess({
    projectId,
    scope: "models:read",
  });
  const canReadPrompts = useHasProjectAccess({
    projectId,
    scope: "prompts:read",
  });
  const models = api.modelRegistry.listRunnable.useQuery(
    { projectId },
    {
      enabled: Boolean(projectId) && (canReadModels || canReadPrompts),
      refetchOnWindowFocus: false,
      retry: false,
    },
  );
  return useMemo(() => {
    if (!models.data) return null;
    const { providerGroups, modelLabels } = groupRegistryJudgeModels(
      models.data,
    );
    return {
      providerGroups,
      modelLabel: (provider: string, model: string) =>
        modelLabels[judgeModelLabelKey(provider, model)] ?? model,
    };
  }, [models.data]);
}
