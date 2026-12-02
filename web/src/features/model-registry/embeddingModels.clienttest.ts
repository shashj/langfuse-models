import { describe, expect, it } from "vitest";

import { embeddingModelsFor } from "@/src/features/model-registry/embeddingModels";

describe("embeddingModelsFor", () => {
  it("lists OpenAI's embedding models for OpenAI itself, with or without its own host", () => {
    const models = [
      "text-embedding-3-small",
      "text-embedding-3-large",
      "text-embedding-ada-002",
    ];
    expect(embeddingModelsFor({ adapter: "openai", baseURL: null })).toEqual(
      models,
    );
    expect(
      embeddingModelsFor({
        adapter: "openai",
        baseURL: "https://api.openai.com/v1",
      }),
    ).toEqual(models);
  });

  it("lists none for an OpenAI-compatible host, which names its own models", () => {
    expect(
      embeddingModelsFor({
        adapter: "openai",
        baseURL: "https://routellm.abacus.ai/v1",
      }),
    ).toEqual([]);
  });

  it("lists Google's, and none for an adapter without an embeddings API", () => {
    expect(
      embeddingModelsFor({ adapter: "google-ai-studio", baseURL: null }),
    ).toEqual(["gemini-embedding-001", "gemini-embedding-2"]);
    expect(embeddingModelsFor({ adapter: "anthropic", baseURL: null })).toEqual(
      [],
    );
  });
});
