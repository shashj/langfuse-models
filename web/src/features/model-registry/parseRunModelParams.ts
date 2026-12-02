import { ZodModelConfig, type ModelConfig } from "@langfuse/shared";

const PREFIX = "model_params.";

/** A stored value is JSON text for a number, boolean or list, and the bare text for a string. */
const parseValue = (raw: string): unknown => {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
};

/**
 * The model parameters an experiment run copied, from its metadata as the events table keeps it:
 * a nested object is stored as one entry per path (`model_params.temperature`,
 * `model_params.providerOptions.reasoning_effort`). Undefined when the run stored none or they
 * cannot be read, so the caller shows no copy.
 */
export function parseRunModelParams(
  metadata: Record<string, string>,
): ModelConfig | undefined {
  const params: Record<string, unknown> = {};
  let found = false;
  for (const [key, raw] of Object.entries(metadata)) {
    if (!key.startsWith(PREFIX)) continue;
    found = true;
    const path = key.slice(PREFIX.length).split(".");
    const last = path.pop() as string;
    let target = params;
    for (const part of path) {
      const next = target[part];
      target = (
        typeof next === "object" && next !== null ? next : (target[part] = {})
      ) as Record<string, unknown>;
    }
    target[last] = parseValue(raw);
  }
  if (!found) return undefined;
  const parsed = ZodModelConfig.safeParse(params);
  return parsed.success ? parsed.data : undefined;
}
