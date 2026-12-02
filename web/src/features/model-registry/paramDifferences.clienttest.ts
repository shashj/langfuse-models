import { describe, expect, it } from "vitest";

import {
  describeParams,
  paramDifferences,
} from "@/src/features/model-registry/paramDifferences";

describe("paramDifferences", () => {
  it("has nothing to say when the parameters are the same, whatever the key order", () => {
    expect(
      paramDifferences(
        { temperature: 0, providerOptions: { a: 1, b: 2 } },
        { providerOptions: { b: 2, a: 1 }, temperature: 0 },
      ),
    ).toEqual([]);
    expect(paramDifferences(null, undefined)).toEqual([]);
    expect(paramDifferences({}, null)).toEqual([]);
  });

  it("has nothing to compare with when the registry entry sets no parameters", () => {
    expect(paramDifferences({ temperature: 0.7 }, null)).toEqual([]);
    expect(paramDifferences({ temperature: 0.7 }, undefined)).toEqual([]);
    expect(paramDifferences({ temperature: 0.7, max_tokens: 512 }, {})).toEqual(
      [],
    );
  });

  it("names each parameter that differs, with both values", () => {
    expect(
      paramDifferences(
        { temperature: 0.7, max_tokens: 512 },
        { temperature: 0, top_p: 0.9, max_tokens: 512 },
      ),
    ).toEqual([
      { label: "Temperature", own: "0.7", registry: "0" },
      { label: "Top P", own: "not set", registry: "0.9" },
    ]);
  });

  it("shows provider options and the reasoning budget readably", () => {
    expect(
      paramDifferences(
        { maxReasoningTokens: 2048 },
        { providerOptions: { reasoning_effort: "high" } },
      ),
    ).toEqual([
      { label: "Max reasoning tokens", own: "2048", registry: "not set" },
      {
        label: "Provider options",
        own: "not set",
        registry: '{"reasoning_effort":"high"}',
      },
    ]);
  });
});

describe("describeParams", () => {
  it("lists only the parameters that are set, labelled, objects as JSON", () => {
    expect(
      describeParams({
        max_tokens: 512,
        temperature: 0,
        providerOptions: { reasoning_effort: "low" },
      }),
    ).toEqual([
      { label: "Temperature", value: "0" },
      { label: "Max tokens", value: "512" },
      { label: "Provider options", value: '{"reasoning_effort":"low"}' },
    ]);
    expect(describeParams(null)).toEqual([]);
  });
});
