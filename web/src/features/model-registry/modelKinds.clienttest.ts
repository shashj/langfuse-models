import { describe, expect, it } from "vitest";

import {
  inferModelKinds,
  modelHasKind,
  parseModelKinds,
  validateRegistryModelFields,
} from "@/src/features/model-registry/modelKinds";

describe("inferModelKinds", () => {
  it("makes an ordinary model a chat model", () => {
    expect(inferModelKinds({ adapter: "openai", modelId: "gpt-4o" })).toEqual([
      "chat",
    ]);
  });

  it("makes a text-adapter decision model both chat and decision", () => {
    expect(
      inferModelKinds({ adapter: "openai", modelId: "gpt-6-luna" }),
    ).toEqual(["chat", "decision"]);
    // No adapter is known when a model is created by hand or through the API.
    expect(inferModelKinds({ modelId: "gemini-decision-1" })).toEqual([
      "chat",
      "decision",
    ]);
  });

  it("makes every model of a decision-only adapter a decision model", () => {
    expect(
      inferModelKinds({ adapter: "typesafe", modelId: "jev-latest" }),
    ).toEqual(["decision"]);
  });

  it("recognises an embedding model by its name", () => {
    expect(inferModelKinds({ modelId: "text-embedding-3-small" })).toEqual([
      "embedding",
    ]);
    expect(
      inferModelKinds({ adapter: "openai", modelId: "my-custom-embed" }),
    ).toEqual(["embedding"]);
  });
});

describe("parseModelKinds", () => {
  it("keeps known kinds once each, maps unknown ones to other, and defaults to chat", () => {
    expect(parseModelKinds(["chat", "decision", "chat"])).toEqual([
      "chat",
      "decision",
    ]);
    expect(parseModelKinds(["rerank"])).toEqual(["other"]);
    expect(parseModelKinds([])).toEqual(["chat"]);
    expect(parseModelKinds(null)).toEqual(["chat"]);
  });
});

describe("modelHasKind", () => {
  it("is true when the list contains the kind", () => {
    expect(modelHasKind(["chat", "decision"], "decision")).toBe(true);
    expect(modelHasKind(["embedding"], "chat")).toBe(false);
  });
});

describe("validateRegistryModelFields", () => {
  const none = {
    contextWindow: null,
    maxOutputTokens: null,
    capabilities: {},
    defaultParams: null,
    details: null,
  };

  it("accepts a chat model with its chat fields and an embedding model with its details", () => {
    expect(
      validateRegistryModelFields({
        kinds: ["chat"],
        ...none,
        contextWindow: 1000,
        capabilities: { tools: true },
        defaultParams: { temperature: 0.2 },
      }),
    ).toBeNull();
    expect(
      validateRegistryModelFields({
        kinds: ["embedding"],
        ...none,
        details: { embedding: { dimensions: 1536 } },
      }),
    ).toBeNull();
  });

  it("rejects chat fields on a model that is not a chat model", () => {
    expect(
      validateRegistryModelFields({
        kinds: ["embedding"],
        ...none,
        defaultParams: { temperature: 0.2 },
      }),
    ).toMatch(/chat/i);
    expect(
      validateRegistryModelFields({
        kinds: ["decision"],
        ...none,
        capabilities: { tools: true },
      }),
    ).toMatch(/chat/i);
  });

  it("rejects details for a kind the model does not have", () => {
    expect(
      validateRegistryModelFields({
        kinds: ["chat"],
        ...none,
        details: { embedding: { dimensions: 1536 } },
      }),
    ).toMatch(/embedding/i);
  });
});
