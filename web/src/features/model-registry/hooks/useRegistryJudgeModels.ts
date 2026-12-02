import { useMemo } from "react";

import type { ModelKind } from "@/src/features/model-registry/modelKinds";

import {
  groupRegistryJudgeModels,
  judgeModelDetails,
  judgeModelLabelKey,
} from "@/src/features/model-registry/registryJudgeModels";
import { useHasProjectAccess } from "@/src/features/rbac/utils/checkProjectAccess";
import { api } from "@/src/utils/api";

/**
 * The models a model picker lists, taken from the project's registry: active entries of one kind
 * that a connection can run, grouped by provider. `models` is null while loading, and for someone who
 * cannot read the registry, so the caller falls back to the connections' own lists. `isPending`
 * tells the two apart.
 */
export function useRegistryJudgeModels(projectId: string, kind: ModelKind) {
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
    { projectId, kind },
    { enabled, refetchOnWindowFocus: false, retry: false },
  );
  const models = useMemo(() => {
    if (!query.data) return null;
    const { providerGroups, modelLabels, modelDetails } =
      groupRegistryJudgeModels(query.data);
    return {
      providerGroups,
      modelLabel: (provider: string, model: string) =>
        modelLabels[judgeModelLabelKey(provider, model)] ?? model,
      modelDetails: (provider: string, model: string) =>
        judgeModelDetails(modelDetails, provider, model),
    };
  }, [query.data]);
  return { models, isPending: enabled && query.isPending };
}
