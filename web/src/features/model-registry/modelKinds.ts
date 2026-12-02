import { z } from "zod";
import {
  isAllowedDecisionModel,
  isDecisionModelAdapter,
  isTextAdapterDecisionModel,
} from "@langfuse/shared";

/**
 * What a model serves. An entry holds a list, because one model can serve several kinds: a text
 * adapter's decision model is also a chat model. `other` is the catch-all for kinds nothing in the
 * product uses yet (rerank, image, audio, moderation); no picker offers it, and a value this build
 * does not know reads as `other`. A kind is a text value checked here, not a database enum, so a
 * new one is a change to this list and nothing else.
 */
export const MODEL_KINDS = ["chat", "embedding", "decision", "other"] as const;
export const ModelKindSchema = z.enum(MODEL_KINDS);
export type ModelKind = z.infer<typeof ModelKindSchema>;

export const MODEL_KIND_LABELS: Record<ModelKind, string> = {
  chat: "Chat",
  embedding: "Embedding",
  decision: "Decision",
  other: "Other",
};

/** The kinds of one entry: at least one, each once. */
export const ModelKindsSchema = z
  .array(ModelKindSchema)
  .min(1, "A model needs at least one kind")
  .refine((kinds) => new Set(kinds).size === kinds.length, {
    message: "Each kind can be listed once",
  });

/** What an embedding model needs to be used: the size of its vectors and what it can read. */
const EmbeddingDetailsSchema = z
  .object({
    dimensions: z.number().int().positive().optional(),
    maxInputTokens: z.number().int().positive().optional(),
  })
  .strict();

/** Kind-specific facts, one object per kind that has any. */
export const RegistryModelDetailsSchema = z
  .object({ embedding: EmbeddingDetailsSchema.optional() })
  .strict();
export type RegistryModelDetails = z.infer<typeof RegistryModelDetailsSchema>;

/** The kinds in a stored value: known ones once each, unknown ones as `other`, chat when empty. */
export function parseModelKinds(value: unknown): ModelKind[] {
  if (!Array.isArray(value)) return ["chat"];
  const kinds = new Set<ModelKind>();
  for (const item of value) {
    const parsed = ModelKindSchema.safeParse(item);
    kinds.add(parsed.success ? parsed.data : "other");
  }
  return kinds.size > 0 ? [...kinds] : ["chat"];
}

export function modelHasKind(
  kinds: readonly ModelKind[],
  kind: ModelKind,
): boolean {
  return kinds.includes(kind);
}

/** The built-in lists never embed; a custom model that does is named for it. */
const isEmbeddingModelId = (modelId: string) => /embed/i.test(modelId);

/**
 * The kinds a model most likely serves, from its connection's adapter when that is known and its
 * name. A guess for a model nobody has classified: an entry's kinds can be edited, and sync does
 * not overwrite an edited entry.
 */
export function inferModelKinds({
  adapter,
  modelId,
}: {
  adapter?: string;
  modelId: string;
}): ModelKind[] {
  if (adapter && isDecisionModelAdapter(adapter)) return ["decision"];
  if (isEmbeddingModelId(modelId)) return ["embedding"];
  const decision = adapter
    ? isAllowedDecisionModel(adapter, modelId)
    : isTextAdapterDecisionModel(modelId);
  return decision ? ["chat", "decision"] : ["chat"];
}

/**
 * An error message when an entry sets a field its kinds do not have, or null. Chat fields are the
 * limits, capabilities and default parameters; details need the kind they describe.
 */
export function validateRegistryModelFields(fields: {
  kinds: readonly ModelKind[];
  contextWindow?: number | null;
  maxOutputTokens?: number | null;
  capabilities?: object | null;
  defaultParams?: object | null;
  details?: RegistryModelDetails | null;
}): string | null {
  const setsChatFields =
    fields.contextWindow != null ||
    fields.maxOutputTokens != null ||
    Object.keys(fields.capabilities ?? {}).length > 0 ||
    fields.defaultParams != null;
  if (setsChatFields && !modelHasKind(fields.kinds, "chat")) {
    return "Context window, max output, capabilities and default parameters apply to chat models only";
  }
  if (fields.details?.embedding && !modelHasKind(fields.kinds, "embedding")) {
    return "Embedding details need the embedding kind";
  }
  return null;
}
