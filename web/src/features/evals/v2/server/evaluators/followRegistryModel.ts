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
 * A definition that follows a registry model, with that entry's current connection, model and
 * default parameters written as the copy stored on the version. The entry has to be in the project
 * and has to serve chat. Every other definition is returned as it is.
 */
export async function applyFollowedRegistryModel(
  prisma: Pick<PrismaClient, "registryModel">,
  projectId: string,
  definition: EvaluatorDefinition,
): Promise<EvaluatorDefinition> {
  if (
    definition.type !== EvalTemplateType.LLM_AS_JUDGE ||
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
