import { describe, expect, it } from "vitest";

import { registryEntryToJudgeSelection } from "./registryEntryToJudgeSelection";

describe("registryEntryToJudgeSelection", () => {
  it("selects the entry's connection and model, with its default parameters", () => {
    expect(
      registryEntryToJudgeSelection({
        provider: "my-openai",
        modelId: "gpt-4o",
        defaultParams: { temperature: 0, max_tokens: 512 },
      }),
    ).toEqual({
      model: { provider: "my-openai", model: "gpt-4o" },
      modelParams: { temperature: 0, max_tokens: 512 },
    });
  });

  it("starts from no parameters for an entry that sets none", () => {
    expect(
      registryEntryToJudgeSelection({
        provider: "my-openai",
        modelId: "gpt-4o",
        defaultParams: null,
      }),
    ).toEqual({
      model: { provider: "my-openai", model: "gpt-4o" },
      modelParams: {},
    });
  });
});
