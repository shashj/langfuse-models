// @vitest-environment node

import { NO_MODEL } from "./promptModelFormValues";
import { promptModelOptions } from "./promptModelOptions";

const models = [
  { id: "a", displayName: "GPT-4o", provider: "openai", status: "active" },
  {
    id: "b",
    displayName: "Old model",
    provider: "openai",
    status: "deprecated",
  },
] as const;

describe("promptModelOptions", () => {
  it("offers no model first, then the active models, with their provider", () => {
    expect(promptModelOptions(models, "")).toEqual([
      { value: NO_MODEL, label: "No model" },
      { value: "a", label: "GPT-4o (openai)" },
    ]);
  });

  it("leaves out no model while the list is being searched, since it is not a search result", () => {
    expect(promptModelOptions(models, "gpt")).toEqual([
      { value: "a", label: "GPT-4o (openai)" },
    ]);
  });
});
