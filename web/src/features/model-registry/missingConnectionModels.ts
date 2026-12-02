import { embeddingModelsFor } from "@/src/features/model-registry/embeddingModels";
import {
  inferModelKinds,
  type ModelKind,
} from "@/src/features/model-registry/modelKinds";

type OfferingConnection = {
  provider: string;
  /** Known for a connection; tells a decision-only adapter's models from chat models. */
  adapter?: string;
  availableModels: readonly string[];
  /** With `adapter` and `baseURL`, decides whether the connection serves default embedding models. */
  withDefaultModels?: boolean;
  baseURL?: string | null;
  /**
   * The models the connection serves as decision models, when it was listed with them. One that
   * `availableModels` does not hold is served only for decisions, not for chat.
   */
  decisionModels?: readonly string[];
};

type OfferedModel = { provider: string; modelId: string; kinds: ModelKind[] };

/** Models closer than this to their creation have not been edited since. */
const UNEDITED_WITHIN_MS = 1000;

const key = (provider: string, modelId: string) => `${provider}::${modelId}`;

/**
 * Each model a connection offers once, trimmed, with the kinds its adapter and name suggest: the
 * models it lists, the decision models it serves, and its default embedding models.
 */
export function connectionModelsWithKinds(
  connections: readonly OfferingConnection[],
): OfferedModel[] {
  const seen = new Set<string>();
  const offered: OfferedModel[] = [];
  for (const connection of connections) {
    for (const model of connection.availableModels) {
      const modelId = model.trim();
      if (!modelId || seen.has(key(connection.provider, modelId))) continue;
      seen.add(key(connection.provider, modelId));
      offered.push({
        provider: connection.provider,
        modelId,
        kinds: inferModelKinds({ adapter: connection.adapter, modelId }),
      });
    }
    for (const model of connection.decisionModels ?? []) {
      const modelId = model.trim();
      if (!modelId || seen.has(key(connection.provider, modelId))) continue;
      seen.add(key(connection.provider, modelId));
      offered.push({
        provider: connection.provider,
        modelId,
        kinds: ["decision"],
      });
    }
    const embeddingDefaults =
      connection.adapter && connection.withDefaultModels
        ? embeddingModelsFor({
            adapter: connection.adapter,
            baseURL: connection.baseURL,
          })
        : [];
    for (const model of embeddingDefaults) {
      if (seen.has(key(connection.provider, model))) continue;
      seen.add(key(connection.provider, model));
      offered.push({
        provider: connection.provider,
        modelId: model,
        kinds: ["embedding"],
      });
    }
  }
  return offered;
}

/**
 * The models that connections offer and the registry does not have yet, each once, in the order
 * the connections list them, with the kinds they most likely serve.
 */
export function missingConnectionModels(
  connections: readonly OfferingConnection[],
  existing: ReadonlyArray<{ provider: string; modelId: string }>,
): OfferedModel[] {
  const known = new Set(existing.map((e) => key(e.provider, e.modelId)));
  return connectionModelsWithKinds(connections).filter(
    ({ provider, modelId }) => !known.has(key(provider, modelId)),
  );
}

/**
 * Entries whose kinds should change: ones that nobody has edited (their update time is their
 * creation time) and that still read as the default `chat` although the model suggests more, such
 * as entries an older release created before kinds existed. An edited entry is never touched.
 */
export function kindCorrections(
  connections: readonly OfferingConnection[],
  existing: ReadonlyArray<{
    provider: string;
    modelId: string;
    kinds: string[];
    createdAt: Date;
    updatedAt: Date;
  }>,
): OfferedModel[] {
  const rows = new Map(existing.map((e) => [key(e.provider, e.modelId), e]));
  return connectionModelsWithKinds(connections).filter((offered) => {
    const row = rows.get(key(offered.provider, offered.modelId));
    if (!row) return false;
    const unedited =
      row.updatedAt.getTime() - row.createdAt.getTime() < UNEDITED_WITHIN_MS;
    const readsChat = row.kinds.length === 1 && row.kinds[0] === "chat";
    const suggestsMore =
      offered.kinds.length !== 1 || offered.kinds[0] !== "chat";
    return unedited && readsChat && suggestsMore;
  });
}
