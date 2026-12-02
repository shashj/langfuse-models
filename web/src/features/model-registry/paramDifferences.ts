import isEqual from "lodash/isEqual";

import type { ModelConfig } from "@langfuse/shared";

const PARAMS: Array<{ key: keyof ModelConfig; label: string }> = [
  { key: "temperature", label: "Temperature" },
  { key: "top_p", label: "Top P" },
  { key: "max_tokens", label: "Max tokens" },
  { key: "maxReasoningTokens", label: "Max reasoning tokens" },
  { key: "providerOptions", label: "Provider options" },
];

const show = (value: unknown) => {
  if (value === undefined) return "not set";
  return typeof value === "object" ? JSON.stringify(value) : String(value);
};

/** The parameters a configuration sets, labelled, in a fixed order. Parameters it leaves out are absent. */
export function describeParams(
  params: ModelConfig | null | undefined,
): Array<{ label: string; value: string }> {
  return PARAMS.filter(({ key }) => params?.[key] !== undefined).map(
    ({ key, label }) => ({ label, value: show(params?.[key]) }),
  );
}

/**
 * The parameters that a copy and a registry entry's defaults set differently, with both values.
 * A copy differing is not necessarily stale (its parameters may have been tuned on purpose), so
 * this only reports the difference. An entry that sets no parameters (every entry the registry
 * adds for a connection's model starts that way) has nothing to differ from.
 */
export function paramDifferences(
  own: ModelConfig | null | undefined,
  registry: ModelConfig | null | undefined,
): Array<{ label: string; own: string; registry: string }> {
  if (!registry || Object.keys(registry).length === 0) return [];
  return PARAMS.filter(({ key }) => !isEqual(own?.[key], registry?.[key])).map(
    ({ key, label }) => ({
      label,
      own: show(own?.[key]),
      registry: show(registry?.[key]),
    }),
  );
}
