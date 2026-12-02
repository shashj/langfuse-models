import { describe, expect, it } from "vitest";

import { registryMatchState } from "@/src/features/model-registry/registryMatchState";

const entry = (
  provider: string,
  modelId: string,
  status: "active" | "deprecated" = "active",
) => ({ id: `${provider}-${modelId}`, provider, modelId, status });

describe("registryMatchState", () => {
  it("is none for a model no entry names, and registry for one active entry", () => {
    expect(registryMatchState([])).toEqual({ state: "none" });
    expect(registryMatchState([entry("a", "m")])).toEqual({
      state: "registry",
      entry: entry("a", "m"),
    });
  });

  it("is deprecated when the only entries are deprecated", () => {
    expect(registryMatchState([entry("a", "m", "deprecated")])).toEqual({
      state: "deprecated",
      entry: entry("a", "m", "deprecated"),
    });
  });

  it("prefers the one active entry over a deprecated one", () => {
    expect(
      registryMatchState([entry("a", "m", "deprecated"), entry("b", "m")]),
    ).toMatchObject({ state: "registry", entry: { provider: "b" } });
  });

  it("is ambiguous when several active entries share the model id", () => {
    expect(
      registryMatchState([entry("a", "m"), entry("b", "m")]),
    ).toMatchObject({ state: "ambiguous" });
  });

  it("narrows to the provider when it is known", () => {
    expect(
      registryMatchState([entry("a", "m"), entry("b", "m")], "b"),
    ).toMatchObject({ state: "registry", entry: { provider: "b" } });
    expect(registryMatchState([entry("a", "m")], "other")).toEqual({
      state: "none",
    });
  });
});
