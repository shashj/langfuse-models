export type RegistryJudgeModel = {
  provider: string;
  modelId: string;
  displayName: string;
};

/** The key a model's display name is stored under in `modelLabels`. */
export const judgeModelLabelKey = (provider: string, modelId: string) =>
  JSON.stringify([provider, modelId]);

/**
 * Registry entries as the groups a judge model picker lists (provider with its model ids, in the
 * order given), and the display names of the entries whose name differs from the model id.
 */
export function groupRegistryJudgeModels(models: RegistryJudgeModel[]) {
  const groups = new Map<string, string[]>();
  const modelLabels: Record<string, string> = {};
  for (const { provider, modelId, displayName } of models) {
    const ids = groups.get(provider) ?? [];
    if (!ids.includes(modelId)) ids.push(modelId);
    groups.set(provider, ids);
    if (displayName && displayName !== modelId) {
      modelLabels[judgeModelLabelKey(provider, modelId)] = displayName;
    }
  }
  return {
    providerGroups: Array.from(groups.entries()),
    modelLabels,
  };
}

/**
 * Narrows a connection-derived picker list to the models the project's registry offers (active
 * entries that a connection can run). `saved` stays in the list so the model a slot already uses
 * can be seen even when the registry no longer offers it. A null registry list, while it loads
 * or for someone who cannot read it, leaves the connections' models as they are.
 */
export function onlyRegistryModels(
  groups: Array<[string, string[]]>,
  registry: Array<[string, string[]]> | null,
  saved?: { provider: string; model: string } | null,
): Array<[string, string[]]> {
  if (!registry) return groups;
  const offered = new Map(registry);
  return groups
    .map(([provider, models]): [string, string[]] => [
      provider,
      models.filter(
        (model) =>
          offered.get(provider)?.includes(model) ||
          (saved?.provider === provider && saved.model === model),
      ),
    ])
    .filter(([, models]) => models.length > 0);
}
