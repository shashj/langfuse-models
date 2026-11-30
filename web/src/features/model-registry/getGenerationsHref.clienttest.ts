import { describe, expect, it } from "vitest";
import { decodeFiltersGeneric } from "@langfuse/shared";

import { getRegistryModelGenerationsHref } from "@/src/features/model-registry/getGenerationsHref";

const filtersIn = (href: string) =>
  decodeFiltersGeneric(
    new URL(href, "http://localhost").searchParams.get("filter") ?? "",
  );

const params = {
  projectId: "project-1",
  pricingModelId: "price-1",
  dateRange: "30d",
};

describe("getRegistryModelGenerationsHref", () => {
  it("opens the generations that matched the pricing definition", () => {
    const href = getRegistryModelGenerationsHref({
      ...params,
      isV4: false,
      otherModelNames: [],
    });

    expect(href.startsWith("/project/project-1/observations?filter=")).toBe(
      true,
    );
    expect(filtersIn(href)).toMatchObject([
      { column: "modelId", operator: "any of", value: ["price-1"] },
    ]);
  });

  it("leaves out the model names that other entries on the same definition own", () => {
    const names = ["gpt-4o-2024-08-06", "gpt-4o:v1,x"];

    const legacy = getRegistryModelGenerationsHref({
      ...params,
      isV4: false,
      otherModelNames: names,
    });
    const v4 = getRegistryModelGenerationsHref({
      ...params,
      isV4: true,
      otherModelNames: names,
    });

    // The provided model name is `model` in the observations table and
    // `providedModelName` in the events table that v4 reads.
    expect(filtersIn(legacy)[1]).toMatchObject({
      column: "model",
      type: "stringOptions",
      operator: "none of",
      value: names,
    });
    expect(v4.startsWith("/project/project-1/traces?filter=")).toBe(true);
    expect(filtersIn(v4)[1]).toMatchObject({
      column: "providedModelName",
      type: "stringOptions",
      operator: "none of",
      value: names,
    });
  });

  it("opens every environment, because the count covers them all", () => {
    // The tables hide internal environments, such as the one UI experiments run in, unless asked.
    for (const isV4 of [true, false]) {
      const href = getRegistryModelGenerationsHref({
        ...params,
        isV4,
        otherModelNames: [],
      });
      expect(
        new URL(href, "http://localhost").searchParams.get(
          "showAllEnvironments",
        ),
      ).toBe("true");
    }
  });
});
