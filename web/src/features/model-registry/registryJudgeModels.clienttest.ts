import { describe, expect, it } from "vitest";

import {
  groupRegistryJudgeModels,
  judgeModelLabelKey,
} from "@/src/features/model-registry/registryJudgeModels";

describe("groupRegistryJudgeModels", () => {
  it("groups entries by provider and labels only the ones with their own display name", () => {
    const { providerGroups, modelLabels } = groupRegistryJudgeModels([
      { provider: "openai", modelId: "gpt-4o", displayName: "GPT-4o" },
      {
        provider: "openai",
        modelId: "gpt-4o-mini",
        displayName: "gpt-4o-mini",
      },
      { provider: "abacusai", modelId: "claude-5", displayName: "claude-5" },
    ]);
    expect(providerGroups).toEqual([
      ["openai", ["gpt-4o", "gpt-4o-mini"]],
      ["abacusai", ["claude-5"]],
    ]);
    expect(modelLabels).toEqual({
      [judgeModelLabelKey("openai", "gpt-4o")]: "GPT-4o",
    });
  });
});
