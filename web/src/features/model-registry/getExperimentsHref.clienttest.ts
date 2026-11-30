import { describe, expect, it } from "vitest";
import { decodeFiltersGeneric } from "@langfuse/shared";

import { getRegistryModelExperimentsHref } from "@/src/features/model-registry/getExperimentsHref";

// The page reads the query parameter once, then decodes the filter format.
const filtersIn = (href: string) =>
  decodeFiltersGeneric(
    new URL(href, "http://localhost").searchParams.get("filter") ?? "",
  );

describe("getRegistryModelExperimentsHref", () => {
  it("filters the experiments page on the run's provider and model", () => {
    const href = getRegistryModelExperimentsHref({
      projectId: "project-1",
      provider: "openai",
      modelId: "gpt-4o",
      registryModelId: "entry-1",
      matchByRegistryId: false,
      dateRange: "30d",
    });
    expect(href.startsWith("/project/project-1/experiments?filter=")).toBe(
      true,
    );
    expect(
      new URL(href, "http://localhost").searchParams.get("dateRange"),
    ).toBe("30d");
    expect(filtersIn(href)).toMatchObject([
      {
        column: "metadata",
        type: "stringObject",
        key: "provider",
        operator: "=",
        value: "openai",
      },
      {
        column: "metadata",
        type: "stringObject",
        key: "model",
        operator: "=",
        value: "gpt-4o",
      },
    ]);
  });

  it("survives model ids with separators the filter format uses", () => {
    const modelId = "anthropic.claude-3-5:v1/preview;x,y|z";
    const href = getRegistryModelExperimentsHref({
      projectId: "p",
      provider: "bedrock",
      modelId,
      registryModelId: "entry-1",
      matchByRegistryId: false,
      dateRange: "30d",
    });
    expect(filtersIn(href)[1]).toMatchObject({ key: "model", value: modelId });
  });

  it("carries a custom date range through unchanged", () => {
    const dateRange = "1693872000000-1694131199999";
    const href = getRegistryModelExperimentsHref({
      projectId: "p",
      provider: "openai",
      modelId: "gpt-4o",
      registryModelId: "entry-1",
      matchByRegistryId: false,
      dateRange,
    });
    expect(
      new URL(href, "http://localhost").searchParams.get("dateRange"),
    ).toBe(dateRange);
  });

  it("filters on the registry id instead when runs were recorded under another provider or model", () => {
    const href = getRegistryModelExperimentsHref({
      projectId: "project-1",
      provider: "openai",
      modelId: "gpt-4o-renamed",
      registryModelId: "entry-1",
      matchByRegistryId: true,
      dateRange: "30d",
    });

    // The entry was renamed, so its provider and model no longer find the older runs, but the
    // id that every run started from it stored still does.
    expect(filtersIn(href)).toMatchObject([
      {
        column: "metadata",
        type: "stringObject",
        key: "registry_model_id",
        operator: "=",
        value: "entry-1",
      },
    ]);
    expect(filtersIn(href)).toHaveLength(1);
  });
});
