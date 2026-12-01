import type { ModelConfig } from "@langfuse/shared";

import type { JudgeModel } from "@/src/features/evals/v2/judgeModel";
import type { RegistryModelRow } from "@/src/features/model-registry/validation";

/**
 * The model selection an evaluator takes from a registry entry: the entry's connection and model,
 * and its default parameters as the evaluator's own. The evaluator keeps a copy, so later edits to
 * the entry do not change it.
 */
export function registryEntryToJudgeSelection(
  entry: Pick<RegistryModelRow, "provider" | "modelId" | "defaultParams">,
): { model: JudgeModel; modelParams: ModelConfig } {
  return {
    model: { provider: entry.provider, model: entry.modelId },
    modelParams: entry.defaultParams ?? {},
  };
}
