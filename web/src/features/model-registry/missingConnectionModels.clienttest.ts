import { describe, expect, it } from "vitest";

import { missingConnectionModels } from "@/src/features/model-registry/missingConnectionModels";

describe("missingConnectionModels", () => {
  it("lists the models a connection offers that the registry does not have", () => {
    expect(
      missingConnectionModels(
        [
          { provider: "openai", availableModels: ["gpt-4o", "gpt-4o-mini"] },
          { provider: "abacusai", availableModels: ["gpt-5.6-sol"] },
        ],
        [{ provider: "openai", modelId: "gpt-4o" }],
      ),
    ).toEqual([
      { provider: "openai", modelId: "gpt-4o-mini" },
      { provider: "abacusai", modelId: "gpt-5.6-sol" },
    ]);
  });

  it("matches on provider and model together, and lists each pair once", () => {
    expect(
      missingConnectionModels(
        [
          { provider: "a", availableModels: ["m", "m", " "] },
          { provider: "b", availableModels: ["m"] },
        ],
        [{ provider: "a", modelId: "other" }],
      ),
    ).toEqual([
      { provider: "a", modelId: "m" },
      { provider: "b", modelId: "m" },
    ]);
  });

  it("has nothing to add when the registry already has everything", () => {
    expect(
      missingConnectionModels(
        [{ provider: "openai", availableModels: ["gpt-4o"] }],
        [{ provider: "openai", modelId: "gpt-4o" }],
      ),
    ).toEqual([]);
  });
});
