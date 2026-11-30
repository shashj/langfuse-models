import { describe, expect, it } from "vitest";

import {
  MAX_PROVIDER_OPTIONS_CHARS,
  UpsertRegistryModelSchema,
} from "@/src/features/model-registry/validation";

const model = (defaultParams: unknown) => ({
  projectId: "project",
  provider: "openai",
  modelId: "gpt-4o",
  displayName: "GPT-4o",
  defaultParams,
});

describe("UpsertRegistryModelSchema", () => {
  it("rejects provider options above the size limit, so neither the app nor the API stores them", () => {
    const tooLarge = {
      providerOptions: { note: "x".repeat(MAX_PROVIDER_OPTIONS_CHARS) },
    };

    const result = UpsertRegistryModelSchema.safeParse(model(tooLarge));

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]).toMatchObject({
      path: ["defaultParams"],
      message: expect.stringContaining("limited to 10,000 characters"),
    });
    expect(
      UpsertRegistryModelSchema.safeParse(
        model({ providerOptions: { reasoning_effort: "high" } }),
      ).success,
    ).toBe(true);
  });
});
