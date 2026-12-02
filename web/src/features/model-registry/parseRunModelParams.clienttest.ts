import { describe, expect, it } from "vitest";

import { parseRunModelParams } from "@/src/features/model-registry/parseRunModelParams";

describe("parseRunModelParams", () => {
  it("rebuilds the parameters from the dotted keys the events table stores a run's metadata under", () => {
    expect(
      parseRunModelParams({
        model: "gpt-4o",
        provider: "openai",
        "model_params.temperature": "0.2",
        "model_params.max_tokens": "512",
        "model_params.providerOptions.reasoning_effort": "high",
      }),
    ).toEqual({
      temperature: 0.2,
      max_tokens: 512,
      providerOptions: { reasoning_effort: "high" },
    });
  });

  it("is undefined when the run stored no parameters or they cannot be read, so no copy is shown", () => {
    expect(parseRunModelParams({ model: "gpt-4o" })).toBeUndefined();
    expect(
      parseRunModelParams({ "model_params.temperature": "hot" }),
    ).toBeUndefined();
  });
});
