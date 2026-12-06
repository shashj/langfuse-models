import { prisma } from "@langfuse/shared/src/db";
import {
  getGenerationUsageByPricingModel,
  type RegistryUsageSource,
} from "@langfuse/shared/src/server";

import {
  attributeUsage,
  type UsageRow,
} from "@/src/features/model-registry/attributeUsage";
import { resolveRegistryPricing } from "@/src/features/model-registry/server/registryPricing";
import {
  alignRangeToMinutes,
  readThroughUsageCache,
} from "@/src/features/model-registry/server/usageCache";
import { type RegistryModelUsage } from "@/src/features/model-registry/usage";

/**
 * Generation usage per registry model of the project, keyed by registry id.
 *
 * A registry entry is joined to generations through its pricing definition: the worker stores
 * the matched definition on each generation as `internal_model_id`. The definition is the one
 * the user picked for the entry, or else the one that matches its model id. When several entries
 * share a definition, a generation counts for the entry whose model id is its model name (see
 * `attributeUsage`). Entries without a definition are left out of the result, so callers can
 * tell "no pricing" from "no usage".
 *
 * The result covers every entry, whichever page of the Models table asked, so paging does not
 * read ClickHouse again, and is cached for a minute. Only the given time range is read, so the
 * cost follows the range, not the age of the project, and `lastUsed` is the latest generation in
 * the range, or null when there is none.
 */
export async function getRegistryModelUsage(params: {
  projectId: string;
  /** The time range the counts and the last use are read from. */
  from: Date;
  to: Date;
  source: RegistryUsageSource;
}): Promise<Record<string, RegistryModelUsage>> {
  const { projectId, source } = params;
  const { from, to } = alignRangeToMinutes(params);

  // Ordered, because the entries are part of the cache key and a different order is a miss.
  const rows = await prisma.registryModel.findMany({
    where: { projectId },
    orderBy: { id: "asc" },
    select: {
      id: true,
      modelId: true,
      pricingModel: { select: { id: true, modelName: true } },
    },
  });
  const pricing = await resolveRegistryPricing({ projectId, entries: rows });
  const entries = rows.map((row) => ({
    id: row.id,
    modelId: row.modelId,
    pricingModelId: pricing.get(row.id)?.id ?? null,
  }));

  const pricingModelIds = [
    ...new Set(entries.flatMap((entry) => entry.pricingModelId ?? [])),
  ];
  if (pricingModelIds.length === 0) return {};

  return readThroughUsageCache({
    scope: "generations",
    projectId,
    inputs: { source, from, to, entries },
    compute: async () => {
      const generations = await getGenerationUsageByPricingModel({
        projectId,
        source,
        pricingModelIds,
        from,
        to,
      });

      return attributeUsage({
        entries,
        rows: generations satisfies UsageRow[],
      });
    },
  });
}
