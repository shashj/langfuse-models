import { ZodModelConfig } from "@langfuse/shared";

import { describeParams } from "@/src/features/model-registry/paramDifferences";

type DetailsRow = {
  id: string;
  label: string;
  values: { text: string; color?: "warning" }[];
};

/**
 * What a registry entry sets, as the rows of a header's details popover: the entry, its status
 * and its default parameters.
 */
export function registryDetailsRows(entry: {
  displayName: string;
  provider: string;
  status: string;
  defaultParams: unknown;
}): DetailsRow[] {
  const params = describeParams(
    ZodModelConfig.safeParse(entry.defaultParams ?? {}).data,
  );
  return [
    {
      id: "registry",
      label: "Registry model",
      values: [{ text: `${entry.displayName} (${entry.provider})` }],
    },
    {
      id: "status",
      label: "Status",
      values: [
        entry.status === "deprecated"
          ? { text: entry.status, color: "warning" }
          : { text: entry.status },
      ],
    },
    {
      id: "params",
      label: "Default parameters",
      values:
        params.length === 0
          ? [{ text: "None set" }]
          : params.map(({ label, value }) => ({ text: `${label} ${value}` })),
    },
  ];
}
