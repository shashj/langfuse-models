/**
 * The provider and model pairs that connections offer and the registry does not have yet, each
 * once, in the order the connections list them.
 */
export function missingConnectionModels(
  connections: ReadonlyArray<{
    provider: string;
    availableModels: readonly string[];
  }>,
  existing: ReadonlyArray<{ provider: string; modelId: string }>,
): Array<{ provider: string; modelId: string }> {
  const key = (provider: string, modelId: string) => `${provider}::${modelId}`;
  const seen = new Set(existing.map((e) => key(e.provider, e.modelId)));
  const missing: Array<{ provider: string; modelId: string }> = [];
  for (const connection of connections) {
    for (const model of connection.availableModels) {
      const modelId = model.trim();
      if (!modelId || seen.has(key(connection.provider, modelId))) continue;
      seen.add(key(connection.provider, modelId));
      missing.push({ provider: connection.provider, modelId });
    }
  }
  return missing;
}
