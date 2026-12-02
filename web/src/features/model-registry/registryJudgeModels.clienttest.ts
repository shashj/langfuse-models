import { describe, expect, it } from "vitest";

import {
  groupRegistryJudgeModels,
  judgeModelDetails,
  judgeModelLabelKey,
  onlyRegistryModels,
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

it("offers only the models the registry lists, and keeps the saved one", () => {
  const groups: Array<[string, string[]]> = [
    ["openai", ["gpt-4o", "gpt-4o-mini", "retired-model"]],
    ["other", ["x"]],
  ];
  const registry: Array<[string, string[]]> = [["openai", ["gpt-4o"]]];

  expect(onlyRegistryModels(groups, registry)).toEqual([
    ["openai", ["gpt-4o"]],
  ]);
  expect(
    onlyRegistryModels(groups, registry, {
      provider: "openai",
      model: "retired-model",
    }),
  ).toEqual([["openai", ["gpt-4o", "retired-model"]]]);
  // Without a registry list, such as while it loads, the connections' models stay.
  expect(onlyRegistryModels(groups, null)).toBe(groups);
});

describe("judgeModelDetails", () => {
  it("finds the details an entry sets by provider and model", () => {
    const { modelDetails } = groupRegistryJudgeModels([
      {
        provider: "openai",
        modelId: "text-embedding-3-small",
        displayName: "text-embedding-3-small",
        details: { embedding: { dimensions: 1536 } },
      },
      { provider: "openai", modelId: "gpt-4o", displayName: "gpt-4o" },
    ]);
    expect(
      judgeModelDetails(modelDetails, "openai", "text-embedding-3-small"),
    ).toEqual({ embedding: { dimensions: 1536 } });
    expect(judgeModelDetails(modelDetails, "openai", "gpt-4o")).toBeNull();
  });
});
