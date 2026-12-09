import { TEXT_ADAPTER_DECISION_MODEL_IDS } from "@langfuse/shared";

import type { JudgeModel } from "@/src/features/evals/v2/judgeModel";
import { onlyRegistryModels } from "@/src/features/model-registry/registryJudgeModels";

import {
  decisionModelsByProvider,
  type DecisionModelConnection,
} from "@/src/features/evals/v2/fns/evaluators/decisionModelsByProvider";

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
