import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { type Session } from "next-auth";

import { LangfuseNotFoundError, type Prisma } from "@langfuse/shared";
import { escapeSqlLikePattern } from "@langfuse/shared/src/server";
import { connectionModelsWithKinds } from "@/src/features/model-registry/missingConnectionModels";
import {
  inferModelKinds,
  ModelKindSchema,
  parseModelKinds,
  RegistryModelDetailsSchema,
} from "@/src/features/model-registry/modelKinds";
import { auditLog } from "@/src/features/audit-logs/auditLog";
import { LlmConnectionService } from "@/src/features/llm-api-key/server/llmConnectionService";
import {
  registryModelInclude,
  toRegistryModelRow,
} from "@/src/features/model-registry/server/mapRegistryModel";
import { resolveRegistryPricing } from "@/src/features/model-registry/server/registryPricing";
import { getRegistryExperimentUsage } from "@/src/features/model-registry/server/registryExperimentUsage";
import { getRegistryModelUsage } from "@/src/features/model-registry/server/registryModelUsage";
import { syncRegistryFromConnections } from "@/src/features/model-registry/server/syncRegistryFromConnections";
import {
  removeRegistryModel,
  saveRegistryModel,
} from "@/src/features/model-registry/server/registryModelService";
import {
  type RegistryConnection,
  type RegistryConnectionScope,
  RegistryModelListInputSchema,
  UpsertRegistryModelSchema,
} from "@/src/features/model-registry/validation";
import {
  hasProjectAccess,
  throwIfNoProjectAccess,
} from "@/src/features/rbac/utils/checkProjectAccess";
import {
  createTRPCRouter,
  protectedProjectProcedure,
} from "@/src/server/api/trpc";

// Anyone who can read prompts must be able to read the registry, because a
// prompt version can reference a registry model.
const REGISTRY_READ_SCOPES = ["models:read", "prompts:read"] as const;

function throwIfCannotReadRegistry(params: {
  session: Session | null;
  projectId: string;
}) {
  const allowed = REGISTRY_READ_SCOPES.some((scope) =>
    hasProjectAccess({ ...params, scope }),
  );
  if (!allowed) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "User does not have access to this resource or action",
    });
  }
}

type ProjectOwner = {
  type: "project";
  projectId: string;
  organizationId: string;
};

/**
 * Which `provider` + `modelId` pairs an effective LLM connection can run, which providers have
 * one, and whether that connection is the project's or the organization's. Decision-only
 * connections, the decision models a text adapter serves and the default embedding models are
 * included: the registry holds them under their own kind.
 */
async function getRunnableModelKeys(owner: ProjectOwner) {
  const { data } =
    await new LlmConnectionService().listEffectiveWithAvailableModels({
      owner,
      includeDecisionModels: true,
    });
  const keys = new Set<string>();
  const scopes = new Map<string, RegistryConnectionScope>();
  for (const connection of data) {
    scopes.set(connection.provider, connection.scope ?? "project");
  }
  for (const { provider, modelId } of connectionModelsWithKinds(data)) {
    keys.add(`${provider}::${modelId}`);
  }
  return { keys, scopes, connections: data };
}

const runnableKey = (provider: string, modelId: string) =>
  `${provider}::${modelId}`;

function getConnection(
  runnable: { keys: Set<string>; scopes: Map<string, RegistryConnectionScope> },
  entry: { provider: string; modelId: string },
): RegistryConnection {
  const scope = runnable.scopes.get(entry.provider);
  if (!scope) return { status: "no_connection", scope: null };
  return {
    status: runnable.keys.has(runnableKey(entry.provider, entry.modelId))
      ? "available"
      : "model_not_listed",
    scope,
  };
}

export const modelRegistryRouter = createTRPCRouter({
  getAll: protectedProjectProcedure
    .input(RegistryModelListInputSchema)
    .query(async ({ input, ctx }) => {
      throwIfCannotReadRegistry({
        session: ctx.session,
        projectId: input.projectId,
      });

      const search = escapeSqlLikePattern(input.searchString.trim());
      const where: Prisma.RegistryModelWhereInput = {
        projectId: input.projectId,
        ...(input.kind ? { kinds: { has: input.kind } } : {}),
        ...(search
          ? {
              OR: [
                { displayName: { contains: search, mode: "insensitive" } },
                { modelId: { contains: search, mode: "insensitive" } },
                { provider: { contains: search, mode: "insensitive" } },
              ],
            }
          : {}),
      };

      const runnable = await getRunnableModelKeys({
        type: "project",
        projectId: input.projectId,
        organizationId: ctx.session.orgId,
      });
      // Models the connections offer get their registry entry before the list is read.
      await syncRegistryFromConnections({
        prisma: ctx.prisma,
        projectId: input.projectId,
        connections: runnable.connections,
      });
      const [rows, totalCount] = await Promise.all([
        ctx.prisma.registryModel.findMany({
          where,
          include: registryModelInclude,
          orderBy: [{ provider: "asc" }, { displayName: "asc" }],
          skip: input.page * input.limit,
          take: input.limit,
        }),
        ctx.prisma.registryModel.count({ where }),
      ]);

      const pricing = input.includePricing
        ? await resolveRegistryPricing({
            projectId: input.projectId,
            entries: rows,
          })
        : null;

      return {
        models: rows.map((row) =>
          toRegistryModelRow(
            row,
            getConnection(runnable, row),
            pricing ? (pricing.get(row.id) ?? null) : undefined,
          ),
        ),
        totalCount,
      };
    }),

  /**
   * The models a model picker offers: active entries of one kind that a connection can run, with
   * just what the list needs. Not paged, so a large registry stays complete.
   */
  listRunnable: protectedProjectProcedure
    // The kind is required, so that a picker cannot start listing a kind it cannot run by leaving
    // it out.
    .input(z.object({ projectId: z.string(), kind: ModelKindSchema }))
    .query(async ({ input, ctx }) => {
      throwIfCannotReadRegistry({
        session: ctx.session,
        projectId: input.projectId,
      });

      const runnable = await getRunnableModelKeys({
        type: "project",
        projectId: input.projectId,
        organizationId: ctx.session.orgId,
      });
      await syncRegistryFromConnections({
        prisma: ctx.prisma,
        projectId: input.projectId,
        connections: runnable.connections,
      });
      const rows = await ctx.prisma.registryModel.findMany({
        where: {
          projectId: input.projectId,
          status: "active",
          kinds: { has: input.kind },
        },
        select: {
          provider: true,
          modelId: true,
          displayName: true,
          details: true,
        },
        orderBy: [{ provider: "asc" }, { displayName: "asc" }],
      });
      return rows
        .filter((row) =>
          runnable.keys.has(runnableKey(row.provider, row.modelId)),
        )
        .map(({ details, ...row }) => ({
          ...row,
          details: RegistryModelDetailsSchema.safeParse(details).data ?? null,
        }));
    }),

  getById: protectedProjectProcedure
    .input(z.object({ projectId: z.string(), id: z.string() }))
    .query(async ({ input, ctx }) => {
      throwIfCannotReadRegistry({
        session: ctx.session,
        projectId: input.projectId,
      });

      const row = await ctx.prisma.registryModel.findFirst({
        where: { id: input.id, projectId: input.projectId },
        include: registryModelInclude,
      });
      if (!row) throw new LangfuseNotFoundError("Registry model not found");

      const runnable = await getRunnableModelKeys({
        type: "project",
        projectId: input.projectId,
        organizationId: ctx.session.orgId,
      });
      const pricing = await resolveRegistryPricing({
        projectId: input.projectId,
        entries: [row],
      });
      return toRegistryModelRow(
        row,
        getConnection(runnable, row),
        pricing.get(row.id) ?? null,
      );
    }),

  /**
   * The registry entry for a model a connection offers, or null when none does. A model that a
   * connection offers always has one: it is added here if it is missing, so a picker can take
   * the entry's defaults the moment a model is chosen.
   */
  resolve: protectedProjectProcedure
    .input(
      z.object({
        projectId: z.string(),
        provider: z.string(),
        modelId: z.string(),
      }),
    )
    .query(async ({ input, ctx }) => {
      throwIfCannotReadRegistry({
        session: ctx.session,
        projectId: input.projectId,
      });

      const runnable = await getRunnableModelKeys({
        type: "project",
        projectId: input.projectId,
        organizationId: ctx.session.orgId,
      });
      await syncRegistryFromConnections({
        prisma: ctx.prisma,
        projectId: input.projectId,
        connections: runnable.connections,
        force: true,
      });
      const row = await ctx.prisma.registryModel.findFirst({
        where: {
          projectId: input.projectId,
          provider: input.provider,
          modelId: input.modelId,
        },
        include: registryModelInclude,
      });
      return row
        ? toRegistryModelRow(row, getConnection(runnable, row), undefined)
        : null;
    }),

  upsert: protectedProjectProcedure
    .input(UpsertRegistryModelSchema)
    .mutation(async ({ input, ctx }) => {
      throwIfNoProjectAccess({
        session: ctx.session,
        projectId: input.projectId,
        scope: "models:CUD",
      });

      const { id, projectId, ...fields } = input;

      const { model, created } = await saveRegistryModel({
        prisma: ctx.prisma,
        projectId,
        id,
        input: fields,
      });

      await auditLog({
        session: ctx.session,
        resourceType: "registryModel",
        resourceId: model.id,
        action: created ? "create" : "update",
        after: model,
      });

      return model;
    }),

  delete: protectedProjectProcedure
    .input(z.object({ projectId: z.string(), id: z.string() }))
    .mutation(async ({ input, ctx }) => {
      throwIfNoProjectAccess({
        session: ctx.session,
        projectId: input.projectId,
        scope: "models:CUD",
      });

      const deleted = await removeRegistryModel({
        prisma: ctx.prisma,
        projectId: input.projectId,
        id: input.id,
      });

      await auditLog({
        session: ctx.session,
        resourceType: "registryModel",
        resourceId: input.id,
        action: "delete",
        before: deleted,
      });

      return deleted;
    }),

  /**
   * Registers every model an effective LLM connection can run, skipping ones
   * already in the registry.
   */
  importFromConnections: protectedProjectProcedure
    .input(z.object({ projectId: z.string() }))
    .mutation(async ({ input, ctx }) => {
      throwIfNoProjectAccess({
        session: ctx.session,
        projectId: input.projectId,
        scope: "models:CUD",
      });
      throwIfNoProjectAccess({
        session: ctx.session,
        projectId: input.projectId,
        scope: "llmApiKeys:read",
      });

      const { connections } = await getRunnableModelKeys({
        type: "project",
        projectId: input.projectId,
        organizationId: ctx.session.orgId,
      });

      const candidates = connections.flatMap((connection) =>
        connection.availableModels.map((modelId) => ({
          projectId: input.projectId,
          provider: connection.provider,
          modelId,
          displayName: modelId,
          kinds: inferModelKinds({ adapter: connection.adapter, modelId }),
        })),
      );

      const result = await ctx.prisma.registryModel.createMany({
        data: candidates,
        skipDuplicates: true,
      });

      await auditLog({
        session: ctx.session,
        resourceType: "registryModel",
        resourceId: input.projectId,
        action: "import",
        after: { created: result.count },
      });

      return {
        created: result.count,
        skipped: candidates.length - result.count,
      };
    }),

  /**
   * Light lookup for trace views: registry entries by their own id, by `(provider, modelId)` or
   * by the pricing definition that observations store as `internal_model_id`, or by model id alone
   * for places that know no provider (every connection's entry of that model is returned). An
   * entry is priced
   * by the definition it is linked to, or else the one that matches its model id. Skips the
   * connection lookup that `getAll` and `getById` do.
   */
  lookup: protectedProjectProcedure
    .input(
      z.object({
        projectId: z.string(),
        ids: z.array(z.string()).max(100).default([]),
        pricingModelIds: z.array(z.string()).max(100).default([]),
        // Entries by `(provider, modelId)`, for runs that did not store a registry id.
        pairs: z
          .array(z.object({ provider: z.string(), modelId: z.string() }))
          .max(100)
          .default([]),
        modelIds: z.array(z.string()).max(100).default([]),
      }),
    )
    .query(async ({ input, ctx }) => {
      throwIfCannotReadRegistry({
        session: ctx.session,
        projectId: input.projectId,
      });

      const direct: Prisma.RegistryModelWhereInput[] = [
        ...(input.ids.length > 0 ? [{ id: { in: input.ids } }] : []),
        ...(input.modelIds.length > 0
          ? [{ modelId: { in: input.modelIds } }]
          : []),
        ...input.pairs.map(({ provider, modelId }) => ({ provider, modelId })),
      ];
      if (direct.length === 0 && input.pricingModelIds.length === 0) return [];

      const select = {
        id: true,
        provider: true,
        displayName: true,
        modelId: true,
        status: true,
        kinds: true,
        defaultParams: true,
        pricingModel: { select: { id: true, modelName: true } },
      } satisfies Prisma.RegistryModelSelect;
      const requested =
        direct.length > 0
          ? await ctx.prisma.registryModel.findMany({
              where: { projectId: input.projectId, OR: direct },
              select,
            })
          : [];
      // Entries priced by a requested definition are the ones linked to it and the ones whose
      // model id matches it, so every entry of the project is a candidate.
      const candidates =
        input.pricingModelIds.length > 0
          ? await ctx.prisma.registryModel.findMany({
              where: { projectId: input.projectId },
              select,
            })
          : [];

      const entries = [
        ...new Map(
          [...requested, ...candidates].map((entry) => [entry.id, entry]),
        ).values(),
      ];
      const pricing = await resolveRegistryPricing({
        projectId: input.projectId,
        entries,
      });
      const requestedIds = new Set(requested.map((entry) => entry.id));
      const pricedByRequested = new Set(input.pricingModelIds);

      return entries
        .filter(
          (entry) =>
            requestedIds.has(entry.id) ||
            pricedByRequested.has(pricing.get(entry.id)?.id ?? ""),
        )
        .sort(
          (a, b) =>
            a.displayName.localeCompare(b.displayName) ||
            a.id.localeCompare(b.id),
        )
        .map((entry) => ({
          id: entry.id,
          provider: entry.provider,
          displayName: entry.displayName,
          modelId: entry.modelId,
          status: entry.status,
          kinds: parseModelKinds(entry.kinds),
          defaultParams: entry.defaultParams,
          pricingModelId: pricing.get(entry.id)?.id ?? null,
        }));
    }),

  /**
   * Generation usage of every registry entry of the project in a time range, joined through its
   * pricing definition. Entries without a definition are absent from the result.
   */
  usage: protectedProjectProcedure
    .input(
      z.object({
        projectId: z.string(),
        from: z.date(),
        to: z.date(),
      }),
    )
    .query(async ({ input, ctx }) => {
      throwIfCannotReadRegistry({
        session: ctx.session,
        projectId: input.projectId,
      });
      return getRegistryModelUsage({
        projectId: input.projectId,
        from: input.from,
        to: input.to,
        source: ctx.session.user?.v4BetaEnabled ? "events" : "observations",
      });
    }),

  /**
   * Experiments and datasets of every registry entry of the project in a time range, matched by
   * the registry id an experiment stored or by its provider and model.
   */
  experimentUsage: protectedProjectProcedure
    .input(
      z.object({
        projectId: z.string(),
        from: z.date(),
        to: z.date(),
      }),
    )
    .query(async ({ input, ctx }) => {
      throwIfCannotReadRegistry({
        session: ctx.session,
        projectId: input.projectId,
      });
      throwIfNoProjectAccess({
        session: ctx.session,
        projectId: input.projectId,
        scope: "promptExperiments:read",
      });
      return getRegistryExperimentUsage({
        projectId: input.projectId,
        from: input.from,
        to: input.to,
      });
    }),
});
