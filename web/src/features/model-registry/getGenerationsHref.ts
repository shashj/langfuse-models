import { encodeFiltersGeneric } from "@langfuse/shared";

/**
 * Link to the generations of one registry model, opened on the table that
 * matches the user's read path. Generations are filtered by the pricing model
 * they matched (`internal_model_id`), so a registry model without a pricing
 * link has no such view. Entries can share a definition, and a generation counts for the entry
 * whose model id is its model name, so the model names of the other entries are left out
 * (`otherModelNames`) and each entry opens the generations that its count holds. `dateRange` is
 * the Models page time range in its URL form, so the table opens on the range the counts were
 * read from. The counts cover every environment, while the tables hide the internal ones by
 * default, such as the one UI experiments run in, so the link asks for all of them.
 */
export function getRegistryModelGenerationsHref(params: {
  projectId: string;
  pricingModelId: string;
  otherModelNames: readonly string[];
  isV4: boolean;
  dateRange: string;
}): string {
  const filter = encodeFiltersGeneric([
    {
      column: "modelId",
      type: "stringOptions",
      operator: "any of",
      value: [params.pricingModelId],
    },
    ...(params.otherModelNames.length > 0
      ? [
          {
            // The provided model name: `model` in the observations table, `providedModelName`
            // in the events table that v4 reads.
            column: params.isV4 ? "providedModelName" : "model",
            type: "stringOptions" as const,
            operator: "none of" as const,
            value: [...params.otherModelNames],
          },
        ]
      : []),
  ]);
  const table = params.isV4 ? "traces" : "observations";
  return `/project/${encodeURIComponent(params.projectId)}/${table}?filter=${encodeURIComponent(filter)}&dateRange=${encodeURIComponent(params.dateRange)}&showAllEnvironments=true`;
}
