import { type PrismaClient } from "@langfuse/shared/src/db";

import {
  kindCorrections,
  missingConnectionModels,
} from "@/src/features/model-registry/missingConnectionModels";

const SYNC_INTERVAL_MS = 30_000;
const lastSyncedAt = new Map<string, number>();

/**
 * Adds a registry entry for every model the project's connections can run and the registry does
 * not have, so the registry never lacks a model that can be picked. Existing entries are never
 * touched, except that the kinds of one nobody edited are corrected when they still read as the
 * default chat. New entries are active, with the kinds their adapter and name suggest, unknown
 * capabilities and no default parameters; pricing is matched from the model definitions like for
 * any other entry.
 *
 * Idempotent, so it is safe on any read path: the check runs at most once per interval per
 * project in each web process, unless `force` is set. Returns how many entries were added.
 */
export async function syncRegistryFromConnections(params: {
  prisma: PrismaClient;
  projectId: string;
  connections: ReadonlyArray<{
    provider: string;
    adapter?: string;
    availableModels: readonly string[];
    decisionModels?: readonly string[];
  }>;
  force?: boolean;
}): Promise<number> {
  const { prisma, projectId, connections, force = false } = params;
  const now = Date.now();
  if (!force && now - (lastSyncedAt.get(projectId) ?? 0) < SYNC_INTERVAL_MS) {
    return 0;
  }
  lastSyncedAt.set(projectId, now);

  const existing = await prisma.registryModel.findMany({
    where: { projectId },
    select: {
      provider: true,
      modelId: true,
      kinds: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  for (const { provider, modelId, kinds } of kindCorrections(
    connections,
    existing,
  )) {
    await prisma.registryModel.update({
      where: { projectId_provider_modelId: { projectId, provider, modelId } },
      data: { kinds },
    });
  }
  const missing = missingConnectionModels(connections, existing);
  if (missing.length === 0) return 0;

  const { count } = await prisma.registryModel.createMany({
    data: missing.map(({ provider, modelId, kinds }) => ({
      projectId,
      provider,
      modelId,
      displayName: modelId,
      kinds,
    })),
    skipDuplicates: true,
  });
  return count;
}
