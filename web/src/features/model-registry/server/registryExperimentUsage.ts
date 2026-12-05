import { prisma } from "@langfuse/shared/src/db";
import {
  getExperimentModelGroups,
  type ExperimentModelGroupRow,
} from "@langfuse/shared/src/server";

import { resolveRegistryModelForRun } from "@/src/features/model-registry/resolveRunModel";
import {
  alignRangeToMinutes,
  readThroughUsageCache,
} from "@/src/features/model-registry/server/usageCache";
import { type RegistryExperimentUsage } from "@/src/features/model-registry/usage";

type Entry = { id: string; provider: string; modelId: string };

/** Matches each recorded model group to a registry entry and adds up the counts per entry. */
function attributeExperiments(
  entries: readonly Entry[],
  groups: ExperimentModelGroupRow[],
): Record<string, RegistryExperimentUsage> {
  const datasetsByEntry = new Map<string, Set<string>>();
  const usage: Record<string, RegistryExperimentUsage> = Object.fromEntries(
    entries.map(({ id }) => [
      id,
      { experiments: 0, datasets: 0, lastRun: null, underOtherName: false },
    ]),
  );

  for (const group of groups) {
    const entry = resolveRegistryModelForRun(
      {
        ...(group.registryModelId && {
          registry_model_id: group.registryModelId,
        }),
        ...(group.provider && { provider: group.provider }),
        ...(group.model && { model: group.model }),
      },
      entries,
    );
    if (!entry) continue;

    const entryUsage = usage[entry.id];
    // Matched by the id it stored, while the entry has since been renamed.
    if (
      group.registryModelId === entry.id &&
      (group.provider !== entry.provider || group.model !== entry.modelId)
    ) {
      entryUsage.underOtherName = true;
    }
    entryUsage.experiments += group.experiments;
    if (!entryUsage.lastRun || group.lastRun > entryUsage.lastRun) {
      entryUsage.lastRun = group.lastRun;
    }
    const datasets = datasetsByEntry.get(entry.id) ?? new Set<string>();
    group.datasetIds.forEach((datasetId) => datasets.add(datasetId));
    datasetsByEntry.set(entry.id, datasets);
  }
  for (const [id, datasets] of datasetsByEntry) {
    usage[id].datasets = datasets.size;
  }

  return usage;
}

/**
 * Experiments per registry model of the project, keyed by registry id.
 *
 * An experiment records the provider and model it ran on, and runs started from the registry also
 * record the entry's id. ClickHouse counts the experiments in the time range per recorded
 * `(provider, model, registry id)`, which is a handful of rows however many experiments ran. Each
 * group is then matched to an entry by that id, falling back to `(provider, modelId)`, so
 * experiments from before the id existed are counted too. Every entry is in the result, with
 * zeros when nothing ran on it.
 *
 * The result covers every entry, whichever page of the Models table asked, so paging does not
 * read ClickHouse again, and is cached for a minute.
 */
export async function getRegistryExperimentUsage(params: {
  projectId: string;
  /** The time range of the experiments to count. */
  from: Date;
  to: Date;
}): Promise<Record<string, RegistryExperimentUsage>> {
  const { projectId } = params;
  const { from, to } = alignRangeToMinutes(params);

  // Ordered, because the entries are part of the cache key and a different order is a miss.
  const entries = await prisma.registryModel.findMany({
    where: { projectId },
    orderBy: { id: "asc" },
    select: { id: true, provider: true, modelId: true },
  });
  if (entries.length === 0) return {};

  return readThroughUsageCache({
    scope: "experiments",
    projectId,
    inputs: { from, to, entries },
    compute: async () => {
      // One row per distinct model an experiment ran on, not per experiment. An empty string
      // means the run did not record that key.
      const groups = await getExperimentModelGroups({ projectId, from, to });
      return attributeExperiments(entries, groups);
    },
  });
}
