import { ZodModelConfig } from "@langfuse/shared";

import { describeParams } from "@/src/features/model-registry/paramDifferences";
import type { RegistryMatch } from "@/src/features/model-registry/registryMatchState";

type SummarizedEntry = {
  provider: string;
  status: string;
  displayName: string;
  defaultParams: unknown;
};

function entryLine(entry: SummarizedEntry) {
  const params = describeParams(
    ZodModelConfig.safeParse(entry.defaultParams ?? {}).data,
  );
  const paramsLine =
    params.length === 0
      ? "No default parameters"
      : params.map(({ label, value }) => `${label} ${value}`).join(", ");
  const kind =
    entry.status === "deprecated"
      ? "Deprecated registry model"
      : "Registry model";
  return `${kind} ${entry.displayName} (${entry.provider})\n${paramsLine}`;
}

/**
 * A few lines of plain text on what the registry says about a model, for a place that cannot
 * open the full entry, such as a tooltip. Null for a model that is not in the registry.
 */
export function registryMatchSummary(
  match: RegistryMatch<SummarizedEntry>,
): string | null {
  switch (match.state) {
    case "registry":
    case "deprecated":
      return entryLine(match.entry);
    case "ambiguous":
      return `In the registry under ${match.entries.length} connections: ${match.entries
        .map((entry) => `${entry.displayName} (${entry.provider})`)
        .join(", ")}`;
    case "none":
      return null;
  }
}
