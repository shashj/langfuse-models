import { describe, expect, it } from "vitest";
import { withFollowedRegistryModel } from "./followedRegistryModel";

const stored = {
  provider: "openai",
  model: "gpt-4o",
  modelParams: { temperature: 0.7 },
  registryModelId: "entry-1",
};

describe("withFollowedRegistryModel", () => {
  it("runs on the entry's connection, model and default parameters", () => {
    const resolved = withFollowedRegistryModel(stored, {
      provider: "azure",
      modelId: "gpt-4.1",
      defaultParams: { temperature: 0.1, max_tokens: 512 },
    });

    expect(resolved).toEqual({
      ...stored,
      provider: "azure",
      model: "gpt-4.1",
      modelParams: { temperature: 0.1, max_tokens: 512 },
    });
  });

  it("runs on no parameters when the entry sets none", () => {
    const resolved = withFollowedRegistryModel(stored, {
      provider: "openai",
      modelId: "gpt-4o",
      defaultParams: null,
    });

    expect(resolved.modelParams).toEqual({});
  });

  it("keeps the stored copy when the version follows nothing", () => {
    const copy = { ...stored, registryModelId: null };

    expect(
      withFollowedRegistryModel(copy, {
        provider: "azure",
        modelId: "gpt-4.1",
        defaultParams: null,
      }),
    ).toBe(copy);
  });

  it("keeps the stored copy when the entry cannot be found", () => {
    expect(withFollowedRegistryModel(stored, null)).toBe(stored);
  });
});
