import { describe, expect, it } from "vitest";

import { preferredDecisionModel } from "@/src/features/evals/v2/fns/evaluators/preferredDecisionModel";

const openai = {
  provider: "openai",
  adapter: "openai",
  customModels: [] as string[],
  withDefaultModels: true,
};

describe("preferredDecisionModel with the registry", () => {
  it("takes the first decision model a connection offers when there is no registry list", () => {
    expect(preferredDecisionModel([openai])).toEqual({
      provider: "openai",
      model: "gpt-6-luna",
    });
  });

  it("only takes one the registry lists", () => {
    expect(
      preferredDecisionModel([openai], [["openai", ["gpt-6-luna"]]]),
    ).toEqual({ provider: "openai", model: "gpt-6-luna" });
    expect(
      preferredDecisionModel([openai], [["openai", ["something-else"]]]),
    ).toBeNull();
    expect(preferredDecisionModel([openai], [])).toBeNull();
  });
});
