/** The Models page filtered to one model. */
export const registryModelsHref = (projectId: string, modelId: string) =>
  `/project/${projectId}/models?search=${encodeURIComponent(modelId)}`;
