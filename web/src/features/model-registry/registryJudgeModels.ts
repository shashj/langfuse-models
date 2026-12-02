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
