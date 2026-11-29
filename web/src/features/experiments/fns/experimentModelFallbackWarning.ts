import { type CapabilityWarning } from "@/src/features/experiments/fns/experimentCapabilityWarnings";
import { getConnectionProblem } from "@/src/features/model-registry/connectionProblem";
import { type RegistryModelRow } from "@/src/features/model-registry/validation";

/**
 * A warning for a registry entry the form could not start from because it has no connection, so
 * the form started with another model. A model its connection does not list is kept by the
 * form, so nothing fell back and there is nothing to say. Null until the form has a model.
 */
export function experimentModelFallbackWarning(params: {
  model: Pick<RegistryModelRow, "displayName" | "connection">;
  using: { provider: string; model: string };
}): CapabilityWarning | null {
  const { model, using } = params;
  if (model.connection !== "no_connection" || !using.provider || !using.model) {
    return null;
  }
  const problem = getConnectionProblem(model);
  return problem
    ? {
        code: "modelUnavailable",
        message: `${problem.reason}, so the form started with ${using.provider}: ${using.model} instead. Add the connection or choose another model.`,
      }
    : null;
}
