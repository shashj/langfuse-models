import { describe, expect, it } from "vitest";

import { registryDetailsRows } from "@/src/features/model-registry/registryDetailsRows";

const entry = {
  displayName: "GPT-4o",
  provider: "openai",
  status: "active",
  defaultParams: { temperature: 0.2, max_tokens: 1024 },
};

describe("registryDetailsRows", () => {
  it("names the entry, its status and each default parameter it sets", () => {
    expect(registryDetailsRows(entry)).toEqual([
      {
        id: "registry",
        label: "Registry model",
        values: [{ text: "GPT-4o (openai)" }],
      },
      { id: "status", label: "Status", values: [{ text: "active" }] },
      {
        id: "params",
        label: "Default parameters",
        values: [{ text: "Temperature 0.2" }, { text: "Max tokens 1024" }],
      },
    ]);
  });

  it("says when the entry sets no parameters, and marks a deprecated entry", () => {
    const rows = registryDetailsRows({
      ...entry,
      status: "deprecated",
      defaultParams: null,
    });
    expect(rows[1]?.values).toEqual([{ text: "deprecated", color: "warning" }]);
    expect(rows[2]?.values).toEqual([{ text: "None set" }]);
  });
});
