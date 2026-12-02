/* eslint-disable @repo/export-rules */
import {
  isAllowedDecisionModel,
  LLMAdapter,
  supportedModels,
  supportsDecisionModels,
  TEXT_ADAPTER_DECISION_MODEL_IDS,
} from "@langfuse/shared";

import type { JudgeModel } from "@/src/features/evals/v2/judgeModel";
import { onlyRegistryModels } from "@/src/features/model-registry/registryJudgeModels";

type DecisionModelConnection = {
  provider: string;
  adapter: string;
  customModels: readonly string[];
  withDefaultModels: boolean;
};

function defaultModelsFor(adapter: string): readonly string[] {
  if (adapter === LLMAdapter.TypeSafe) {
    return supportedModels[LLMAdapter.TypeSafe];
  }
  return TEXT_ADAPTER_DECISION_MODEL_IDS[adapter as LLMAdapter] ?? [];
}

/** Decision models each connection can run, keyed by provider. */
export function decisionModelsByProvider(
  connections: readonly DecisionModelConnection[],
): Map<string, string[]> {
  const modelsByProvider = new Map<string, string[]>();
  for (const connection of connections) {
    if (!supportsDecisionModels(connection.adapter)) continue;
    const models = Array.from(
      new Set([
        ...connection.customModels,
        ...(connection.withDefaultModels
          ? defaultModelsFor(connection.adapter)
          : []),
      ]),
    ).filter((model) => isAllowedDecisionModel(connection.adapter, model));
    if (models.length > 0) modelsByProvider.set(connection.provider, models);
  }
  return modelsByProvider;
}

/**
 * OpenAI is the default decision provider, then Google AI Studio. The first
 * allowlisted model a connection actually offers wins, when the registry offers it too.
 * TypeSafe is never chosen for the user.
 */
export function preferredDecisionModel(
  connections: readonly DecisionModelConnection[],
  /** The decision models the registry offers; null while unknown, which leaves every model. */
  registry: Array<[string, string[]]> | null = null,
): JudgeModel | null {
  const modelsByProvider = new Map(
    onlyRegistryModels(
      Array.from(decisionModelsByProvider(connections)),
      registry,
    ),
  );
  for (const model of Object.values(TEXT_ADAPTER_DECISION_MODEL_IDS).flat()) {
    for (const [provider, models] of modelsByProvider) {
      if (models.includes(model)) return { provider, model };
    }
  }
  return null;
}

/** Use the saved choice. Fill an empty decision-model choice from the connection list. */
export function applyFallbackDecisionModel<
  T extends { type: string; selectedModel: JudgeModel | null },
>(state: T, fallback: JudgeModel | null): T {
  if (
    state.type !== "DECISION_MODEL" ||
    state.selectedModel != null ||
    fallback == null
  ) {
    return state;
  }
  return { ...state, selectedModel: fallback };
}
