import { isDeepStrictEqual } from "node:util";
import type { z } from "zod";

import {
  InvalidRequestError,
  LangfuseConflictError,
  LangfuseNotFoundError,
} from "@langfuse/shared";
import {
  Prisma,
  type PrismaClient,
  type RegistryModel,
} from "@langfuse/shared/src/db";
import {
  PromptService,
  redis,
  visibleModelsWhere,
} from "@langfuse/shared/src/server";
import {
  inferModelKinds,
  parseModelKinds,
  validateRegistryModelFields,
} from "@/src/features/model-registry/modelKinds";
import type { UpsertRegistryModelSchema } from "@/src/features/model-registry/validation";

/** The writable fields of a registry model. */
export type RegistryModelInput = Omit<
  z.infer<typeof UpsertRegistryModelSchema>,
  "projectId" | "id"
>;

/**
 * Creates a registry model, or updates the one with `id`. Shared by the tRPC
 * router and the public API, so both enforce the same rules. Callers write
 * the audit log, because only they know who the actor is.
 */
export async function saveRegistryModel(params: {
  prisma: PrismaClient;
  projectId: string;
  id?: string;
  input: RegistryModelInput;
}): Promise<{ model: RegistryModel; created: boolean }> {
  const { prisma, projectId, id, input } = params;
  const { pricingModelId, ...fields } = input;

  // A pricing model must be visible to this project: its own, its
  // organization's, or a Langfuse-managed default. Anything else would let a
  // project link to another project's or organization's pricing.
  if (pricingModelId) {
    const pricingModel = await prisma.model.findFirst({
      where: { AND: [{ id: pricingModelId }, visibleModelsWhere(projectId)] },
      select: { id: true },
    });
    if (!pricingModel) {
      throw new LangfuseNotFoundError("Pricing model not found");
    }
  }

  try {
    const existing = id
      ? await prisma.registryModel.findFirst({
          where: { id, projectId },
          select: {
            provider: true,
            modelId: true,
            defaultParams: true,
            kinds: true,
          },
        })
      : null;
    if (id && !existing) {
      throw new LangfuseNotFoundError("Registry model not found");
    }

    const kinds =
      fields.kinds ??
      (existing
        ? parseModelKinds(existing.kinds)
        : inferModelKinds({ modelId: fields.modelId }));
    const invalid = validateRegistryModelFields({
      kinds,
      contextWindow: fields.contextWindow,
      maxOutputTokens: fields.maxOutputTokens,
      capabilities: fields.capabilities,
      defaultParams: fields.defaultParams,
      details: fields.details,
    });
    if (invalid) throw new InvalidRequestError(invalid);

    const data = {
      provider: fields.provider,
      modelId: fields.modelId,
      displayName: fields.displayName,
      description: fields.description ?? null,
      status: fields.status,
      kinds,
      details: fields.details ?? Prisma.DbNull,
      contextWindow: fields.contextWindow ?? null,
      maxOutputTokens: fields.maxOutputTokens ?? null,
      capabilities: fields.capabilities,
      defaultParams: fields.defaultParams ?? Prisma.DbNull,
      pricingModelId: pricingModelId ?? null,
    };

    const model = id
      ? await prisma.registryModel.update({ where: { id }, data })
      : await prisma.registryModel.create({ data: { ...data, projectId } });

    // Cached prompts carry their model's provider, id and default params and nothing else, so
    // only an edit of one of those makes them stale. A new model has no prompts yet. The cache
    // epoch covers the whole project, so an unrelated edit would otherwise drop every prompt.
    if (
      existing &&
      (existing.provider !== fields.provider ||
        existing.modelId !== fields.modelId ||
        !isDeepStrictEqual(
          asStoredJson(existing.defaultParams),
          asStoredJson(fields.defaultParams),
        ))
    ) {
      await new PromptService(prisma, redis).invalidateCache({ projectId });
    }

    return { model, created: !id };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw new LangfuseConflictError(
        `${fields.modelId} is already registered for provider ${fields.provider}`,
      );
    }
    throw error;
  }
}

/**
 * Deletes a registry model and returns the deleted row. Refuses while prompt
 * versions still use it.
 */
export async function removeRegistryModel(params: {
  prisma: PrismaClient;
  projectId: string;
  id: string;
}): Promise<RegistryModel> {
  const { prisma, projectId, id } = params;

  const existing = await prisma.registryModel.findFirst({
    where: { id, projectId },
  });
  if (!existing) throw new LangfuseNotFoundError("Registry model not found");

  // The database refuses to delete a model that a prompt version references, including one saved
  // while this runs, so the check cannot be raced. The count only words the message.
  try {
    await prisma.registryModel.delete({ where: { id } });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2003"
    ) {
      const [referencingPrompts, referencingEvaluatorVersions] =
        await Promise.all([
          prisma.prompt.count({ where: { projectId, registryModelId: id } }),
          prisma.evaluatorVersion.count({
            where: { registryModelId: id, evaluator: { projectId } },
          }),
        ]);
      const users = [
        referencingPrompts > 0
          ? `${referencingPrompts} prompt version${referencingPrompts === 1 ? "" : "s"}`
          : null,
        referencingEvaluatorVersions > 0
          ? `${referencingEvaluatorVersions} evaluator version${referencingEvaluatorVersions === 1 ? "" : "s"}`
          : null,
      ].filter((user) => user !== null);
      throw new LangfuseConflictError(
        `This model is used by ${users.join(" and ")}. A prompt or evaluator version cannot be edited, so mark the model as deprecated instead: it stays on those versions and is no longer offered for new ones.`,
      );
    }
    throw error;
  }
  await new PromptService(prisma, redis).invalidateCache({ projectId });

  return existing;
}

/**
 * A value as the database stores it, so that two values compare equal when they store the same.
 * The edit dialog sends every param it has a field for, the unset ones as `undefined`, which a
 * stored value does not have.
 */
function asStoredJson(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value ?? null));
}
