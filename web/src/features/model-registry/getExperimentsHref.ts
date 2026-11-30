import { encodeFiltersGeneric } from "@langfuse/shared";

/**
 * Link to the experiments that ran on one model. An experiment records the provider and model it
 * ran on in its metadata, so the Experiments page is filtered on those two keys, which every run
 * has, the ones that started before the registry existed too. Runs started from the registry also
 * store the entry's id, which keeps finding them after the entry's provider or model is edited,
 * and the count matches on it first. When some runs were recorded under other names
 * (`matchByRegistryId`), the provider and model would miss them, so the page is filtered on the
 * id instead. `dateRange` is the Models page time range in its URL form, so the page opens on the
 * range the counts were read from.
 */
export function getRegistryModelExperimentsHref(params: {
  projectId: string;
  provider: string;
  modelId: string;
  registryModelId: string;
  matchByRegistryId: boolean;
  dateRange: string;
}): string {
  const filter = encodeFiltersGeneric(
    params.matchByRegistryId
      ? [
          {
            column: "metadata",
            type: "stringObject",
            key: "registry_model_id",
            operator: "=",
            value: params.registryModelId,
          },
        ]
      : [
          {
            column: "metadata",
            type: "stringObject",
            key: "provider",
            operator: "=",
            value: params.provider,
          },
          {
            column: "metadata",
            type: "stringObject",
            key: "model",
            operator: "=",
            value: params.modelId,
          },
        ],
  );
  return `/project/${encodeURIComponent(params.projectId)}/experiments?filter=${encodeURIComponent(filter)}&dateRange=${encodeURIComponent(params.dateRange)}`;
}
