import { useMemo } from "react";

import {
  groupRegistryJudgeModels,
  judgeModelLabelKey,
} from "@/src/features/model-registry/registryJudgeModels";
import { useHasProjectAccess } from "@/src/features/rbac/utils/checkProjectAccess";
import { api } from "@/src/utils/api";

/**
 * The models a model picker lists, taken from the project's registry: active entries that a
 * connection can run, grouped by provider. `models` is null while loading, and for someone who
 * cannot read the registry, so the caller falls back to the connections' own lists. `isPending`
 * tells the two apart.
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
  const enabled = Boolean(projectId) && (canReadModels || canReadPrompts);
  const query = api.modelRegistry.listRunnable.useQuery(
    { projectId },
    { enabled, refetchOnWindowFocus: false, retry: false },
  );
  const models = useMemo(() => {
    if (!query.data) return null;
    const { providerGroups, modelLabels } = groupRegistryJudgeModels(
      query.data,
    );
    return {
      providerGroups,
      modelLabel: (provider: string, model: string) =>
        modelLabels[judgeModelLabelKey(provider, model)] ?? model,
    };
  }, [query.data]);
  return { models, isPending: enabled && query.isPending };
}
