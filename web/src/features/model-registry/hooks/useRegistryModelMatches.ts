import { useMemo } from "react";

import {
  registryMatchState,
  type RegistryMatch,
} from "@/src/features/model-registry/registryMatchState";
import { useHasProjectAccess } from "@/src/features/rbac/utils/checkProjectAccess";
import { api, type RouterOutputs } from "@/src/utils/api";

export type RegistryLookupEntry =
  RouterOutputs["modelRegistry"]["lookup"][number];

// One lookup takes at most this many model ids. A page that shows more has no badge on the rest.
const MAX_MODELS_PER_LOOKUP = 100;

/**
 * How each of the shown models relates to the registry, from one lookup by model id. Returns null
 * while it loads, and for someone who cannot read the registry, so the caller shows no badge.
 * `provider` is for places that know it; the others match on the model id alone.
 */
export function useRegistryModelMatches(projectId: string, models: string[]) {
  const canReadModels = useHasProjectAccess({
    projectId,
    scope: "models:read",
  });
  const canReadPrompts = useHasProjectAccess({
    projectId,
    scope: "prompts:read",
  });
  const modelIds = useMemo(
    () =>
      [...new Set(models.filter(Boolean))]
        .sort()
        .slice(0, MAX_MODELS_PER_LOOKUP),
    [models],
  );
  const lookup = api.modelRegistry.lookup.useQuery(
    { projectId, modelIds },
    {
      enabled:
        Boolean(projectId) &&
        modelIds.length > 0 &&
        (canReadModels || canReadPrompts),
      refetchOnWindowFocus: false,
      staleTime: 5 * 60 * 1000,
    },
  );
  return useMemo(() => {
    if (!lookup.data) return null;
    const byModel = new Map<string, RegistryLookupEntry[]>();
    for (const entry of lookup.data) {
      byModel.set(entry.modelId, [
        ...(byModel.get(entry.modelId) ?? []),
        entry,
      ]);
    }
    return (
      model: string,
      provider?: string,
    ): RegistryMatch<RegistryLookupEntry> =>
      registryMatchState(byModel.get(model) ?? [], provider);
  }, [lookup.data]);
}

/** The relation of one model to the registry, or null while it loads or without read access. */
export function useRegistryModelMatch({
  projectId,
  provider,
  model,
}: {
  projectId: string;
  provider?: string;
  model: string;
}) {
  const models = useMemo(() => [model], [model]);
  const matches = useRegistryModelMatches(projectId, models);
  return matches && model ? matches(model, provider) : null;
}
