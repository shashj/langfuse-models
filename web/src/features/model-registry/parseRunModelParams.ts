import { ZodModelConfig, type ModelConfig } from "@langfuse/shared";

/**
 * The model parameters an experiment run stored in its metadata, which the events table keeps as
 * JSON text. Undefined when there is none or it cannot be read, so the caller shows no copy.
 */
export function parseRunModelParams(
  raw: string | undefined,
): ModelConfig | undefined {
  if (!raw) return undefined;
  try {
    const parsed = ZodModelConfig.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}
