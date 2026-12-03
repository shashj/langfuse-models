import {
  EvalTemplateType,
  InvalidRequestError,
  ZodModelConfig,
  type PrismaClient,
} from "@langfuse/shared";
import { fetchFollowedRegistryModel } from "@langfuse/shared/src/server";
import {
  modelHasKind,
  parseModelKinds,
} from "@/src/features/model-registry/modelKinds";
import type { EvaluatorDefinition } from "./evaluatorTypes";

/**
 * A definition that follows a registry model, with that entry's current connection and model
 * (and, for an LLM judge, default parameters) written as the copy stored on the version. The entry
 * has to be in the project and has to serve what the evaluator needs: chat for an LLM judge,
 * decisions for a decision-model evaluator. Every other definition is returned as it is.
 */
export async function applyFollowedRegistryModel(
  prisma: Pick<PrismaClient, "registryModel">,
  projectId: string,
  definition: EvaluatorDefinition,
): Promise<EvaluatorDefinition> {
  if (
    (definition.type !== EvalTemplateType.LLM_AS_JUDGE &&
      definition.type !== EvalTemplateType.DECISION_MODEL) ||
    !definition.registryModelId
  ) {
    return definition;
  }

  const entry = await fetchFollowedRegistryModel({
    prisma,
    projectId,
    registryModelId: definition.registryModelId,
  });
  if (!entry) {
    throw new InvalidRequestError(
      "The registry model this evaluator follows was not found in the project.",
    );
  }

  if (definition.type === EvalTemplateType.DECISION_MODEL) {
    if (!modelHasKind(parseModelKinds(entry.kinds), "decision")) {
      throw new InvalidRequestError(
        "A decision-model evaluator can only follow a registry model that serves decisions.",
      );
    }
    return { ...definition, provider: entry.provider, model: entry.modelId };
  }

  if (!modelHasKind(parseModelKinds(entry.kinds), "chat")) {
    throw new InvalidRequestError(
      "An LLM-as-a-judge evaluator can only follow a registry model that serves chat.",
    );
  }
  const modelParams = ZodModelConfig.safeParse(entry.defaultParams ?? {});
  if (!modelParams.success) {
    throw new InvalidRequestError(
      "The default parameters of the registry model this evaluator follows are not valid model parameters.",
    );
  }

  return {
    ...definition,
    provider: entry.provider,
    model: entry.modelId,
    modelParams: modelParams.data,
  };
}
