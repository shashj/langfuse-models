import { type RegistryModelRow } from "@/src/features/model-registry/validation";

/**
 * Why a registry entry cannot be applied by a form, or null when a connection can run it.
 * `summary` is for a label, `reason` starts a sentence.
 */
export function getConnectionProblem(
  model: Pick<RegistryModelRow, "displayName" | "connection">,
): { summary: string; reason: string } | null {
  switch (model.connection) {
    case "no_connection":
      return {
        summary: "No LLM connection",
        reason: `${model.displayName} has no LLM connection`,
      };
    case "model_not_listed":
      return {
        summary: "Not in the connection's model list",
        reason: `${model.displayName} is not in its connection's model list`,
      };
    case "available":
      return null;
  }
}
