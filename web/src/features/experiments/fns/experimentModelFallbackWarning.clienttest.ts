import { describe, expect, it } from "vitest";

import { experimentModelFallbackWarning } from "@/src/features/experiments/fns/experimentModelFallbackWarning";

describe("experimentModelFallbackWarning", () => {
  const entry = { displayName: "GPT-4o" };
  const using = { provider: "abacusai", model: "claude-sonnet-5" };

  it("says which model the form started with when the entry has no connection", () => {
    expect(
      experimentModelFallbackWarning({
        model: { ...entry, connection: "no_connection" },
        using,
      }),
    ).toEqual({
      code: "modelUnavailable",
      message:
        "GPT-4o has no LLM connection, so the form started with abacusai: claude-sonnet-5 instead. Add the connection or choose another model.",
    });
  });

  it("says nothing when the form keeps the model or does not have one yet", () => {
    // The form keeps a model its connection does not list, so nothing fell back.
    expect(
      experimentModelFallbackWarning({
        model: { ...entry, connection: "model_not_listed" },
        using,
      }),
    ).toBeNull();
    expect(
      experimentModelFallbackWarning({
        model: { ...entry, connection: "available" },
        using,
      }),
    ).toBeNull();
    expect(
      experimentModelFallbackWarning({
        model: { ...entry, connection: "no_connection" },
        using: { provider: "", model: "" },
      }),
    ).toBeNull();
  });
});
