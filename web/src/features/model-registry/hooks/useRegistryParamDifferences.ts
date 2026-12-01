import type { ModelConfig } from "@langfuse/shared";

import { paramDifferences } from "@/src/features/model-registry/paramDifferences";
import { api } from "@/src/utils/api";

/**
 * How a copied model's parameters differ from the registry entry that its provider and model name,
 * or null when there is no such entry or nothing differs. An empty provider or model reads
 * nothing.
 */
export function useRegistryParamDifferences({
  projectId,
  provider,
  model,
  modelParams,
}: {
  projectId: string;
  provider: string;
  model: string;
  modelParams: ModelConfig | null;
}) {
  // The same lookup the Registry model field runs, so it is read once.
  const found = api.modelRegistry.lookup.useQuery(
    { projectId, pairs: [{ provider, modelId: model }] },
    { enabled: Boolean(provider && model) },
  );
  const entryId = found.data?.[0]?.id;
  const entry = api.modelRegistry.getById.useQuery(
    { projectId, id: entryId as string },
    { enabled: Boolean(entryId), refetchOnWindowFocus: false, retry: false },
  ).data;
  if (!provider || !model || !entry) return null;

  const differences = paramDifferences(modelParams, entry.defaultParams);
  if (differences.length === 0) return null;
  return {
    displayName: entry.displayName,
    differences,
    defaults: entry.defaultParams ?? {},
  };
}
