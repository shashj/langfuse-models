import { describe, expect, it } from "vitest";

import { registryMatchSummary } from "@/src/features/model-registry/registryMatchSummary";
import { registryMatchState } from "@/src/features/model-registry/registryMatchState";

const entry = (
  provider: string,
  displayName: string,
  status: "active" | "deprecated" = "active",
  defaultParams: unknown = null,
) => ({
  id: displayName,
  provider,
  displayName,
  modelId: "m",
  status,
  defaultParams,
});

describe("registryMatchSummary", () => {
  it("names the entry and the parameters it sets", () => {
    expect(
      registryMatchSummary(
        registryMatchState([
          entry("openai", "GPT-4o", "active", {
            temperature: 0.2,
            max_tokens: 1024,
          }),
        ]),
      ),
    ).toBe("Registry model GPT-4o (openai)\nTemperature 0.2, Max tokens 1024");
  });

  it("says when an entry sets no parameters, and when it is deprecated", () => {
    expect(
      registryMatchSummary(
        registryMatchState([entry("openai", "GPT-4o", "deprecated")]),
      ),
    ).toBe("Deprecated registry model GPT-4o (openai)\nNo default parameters");
  });

  it("lists the entries that share the model id, and has nothing for a model not in the registry", () => {
    expect(
      registryMatchSummary(
        registryMatchState([entry("a", "One"), entry("b", "Two")]),
      ),
    ).toBe("In the registry under 2 connections: One (a), Two (b)");
    expect(registryMatchSummary(registryMatchState([]))).toBeNull();
  });
});
