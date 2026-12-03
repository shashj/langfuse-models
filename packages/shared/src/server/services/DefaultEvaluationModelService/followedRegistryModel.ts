import type { Prisma, PrismaClient, RegistryModel } from "@prisma/client";

/** The part of a registry entry an evaluator that follows it runs on. */
export type FollowedRegistryModel = Pick<
  RegistryModel,
  "provider" | "modelId" | "defaultParams"
>;

type EvaluatorModelFields = {
  provider: string | null;
  model: string | null;
  modelParams: Prisma.JsonValue | Prisma.InputJsonValue | null;
  registryModelId?: string | null;
};

/**
 * The version's model as it runs. A version that follows a registry entry runs on the entry's
 * current connection, model and default parameters; every other version, and a followed entry that
 * cannot be found, runs on the copy stored on the version.
 */
export function withFollowedRegistryModel<T extends EvaluatorModelFields>(
  version: T,
  entry: FollowedRegistryModel | null,
): T {
  if (!version.registryModelId || !entry) return version;

  return {
    ...version,
    provider: entry.provider,
    model: entry.modelId,
    modelParams: entry.defaultParams ?? {},
  };
}

/** The entry a version follows, if it is still in the project. */
export async function fetchFollowedRegistryModel(params: {
  prisma: Pick<PrismaClient, "registryModel">;
  projectId: string;
  registryModelId: string | null | undefined;
}): Promise<(FollowedRegistryModel & { kinds: string[] }) | null> {
  if (!params.registryModelId) return null;

  return params.prisma.registryModel.findFirst({
    where: { id: params.registryModelId, projectId: params.projectId },
    select: {
      provider: true,
      modelId: true,
      defaultParams: true,
      kinds: true,
    },
  });
}

/** `withFollowedRegistryModel` for a version read from the database. */
export async function resolveFollowedRegistryModel<
  T extends EvaluatorModelFields,
>(params: {
  prisma: Pick<PrismaClient, "registryModel">;
  projectId: string;
  version: T;
}): Promise<T> {
  const entry = await fetchFollowedRegistryModel({
    prisma: params.prisma,
    projectId: params.projectId,
    registryModelId: params.version.registryModelId,
  });

  return withFollowedRegistryModel(params.version, entry);
}
