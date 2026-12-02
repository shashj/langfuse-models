import { describe, expect, it } from "vitest";

import { parseRunModelParams } from "@/src/features/model-registry/parseRunModelParams";

describe("parseRunModelParams", () => {
  it("reads the parameters an experiment run stored as JSON text", () => {
    expect(parseRunModelParams('{"temperature":0.2,"max_tokens":512}')).toEqual(
      { temperature: 0.2, max_tokens: 512 },
    );
  });

  it("is undefined when the run stored nothing readable, so no copy is shown", () => {
    expect(parseRunModelParams(undefined)).toBeUndefined();
    expect(parseRunModelParams("not json")).toBeUndefined();
    expect(parseRunModelParams('{"temperature":"hot"}')).toBeUndefined();
  });
});
