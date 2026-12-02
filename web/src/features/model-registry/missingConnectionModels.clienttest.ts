import { describe, expect, it } from "vitest";

import {
  kindCorrections,
  missingConnectionModels,
} from "@/src/features/model-registry/missingConnectionModels";

describe("missingConnectionModels", () => {
  it("lists the models a connection offers that the registry does not have", () => {
    expect(
      missingConnectionModels(
        [
          { provider: "openai", availableModels: ["gpt-4o", "gpt-4o-mini"] },
          { provider: "abacusai", availableModels: ["gpt-5.6-sol"] },
        ],
        [{ provider: "openai", modelId: "gpt-4o" }],
      ),
    ).toEqual([
      { provider: "openai", modelId: "gpt-4o-mini", kinds: ["chat"] },
      { provider: "abacusai", modelId: "gpt-5.6-sol", kinds: ["chat"] },
    ]);
  });

  it("matches on provider and model together, and lists each pair once", () => {
    expect(
      missingConnectionModels(
        [
          { provider: "a", availableModels: ["m", "m", " "] },
          { provider: "b", availableModels: ["m"] },
        ],
        [{ provider: "a", modelId: "other" }],
      ),
    ).toEqual([
      { provider: "a", modelId: "m", kinds: ["chat"] },
      { provider: "b", modelId: "m", kinds: ["chat"] },
    ]);
  });

  it("has nothing to add when the registry already has everything", () => {
    expect(
      missingConnectionModels(
        [{ provider: "openai", availableModels: ["gpt-4o"] }],
        [{ provider: "openai", modelId: "gpt-4o" }],
      ),
    ).toEqual([]);
  });
});

describe("missingConnectionModels kinds", () => {
  it("gives each model the kinds its adapter and name suggest", () => {
    expect(
      missingConnectionModels(
        [
          {
            provider: "openai",
            adapter: "openai",
            availableModels: ["gpt-4o", "gpt-6-luna", "my-embed"],
          },
          { provider: "jev", adapter: "typesafe", availableModels: ["jev-1"] },
        ],
        [],
      ),
    ).toEqual([
      { provider: "openai", modelId: "gpt-4o", kinds: ["chat"] },
      {
        provider: "openai",
        modelId: "gpt-6-luna",
        kinds: ["chat", "decision"],
      },
      { provider: "openai", modelId: "my-embed", kinds: ["embedding"] },
      { provider: "jev", modelId: "jev-1", kinds: ["decision"] },
    ]);
  });
});

describe("missingConnectionModels decision models", () => {
  it("adds a decision model a connection serves although it does not list it, as decision only", () => {
    expect(
      missingConnectionModels(
        [
          {
            provider: "google",
            adapter: "google-ai-studio",
            availableModels: ["gemini-2.5-flash"],
            decisionModels: ["gemini-decision-1"],
          },
          {
            provider: "openai",
            adapter: "openai",
            availableModels: ["gpt-6-luna"],
            decisionModels: ["gpt-6-luna"],
          },
        ],
        [],
      ),
    ).toEqual([
      { provider: "google", modelId: "gemini-2.5-flash", kinds: ["chat"] },
      { provider: "google", modelId: "gemini-decision-1", kinds: ["decision"] },
      {
        provider: "openai",
        modelId: "gpt-6-luna",
        kinds: ["chat", "decision"],
      },
    ]);
  });
});

describe("missingConnectionModels embedding models", () => {
  it("adds the default embedding models of a connection that offers its default models, as embedding", () => {
    expect(
      missingConnectionModels(
        [
          {
            provider: "openai",
            adapter: "openai",
            withDefaultModels: true,
            baseURL: null,
            availableModels: ["gpt-4o"],
          },
          {
            provider: "compatible",
            adapter: "openai",
            withDefaultModels: true,
            baseURL: "https://routellm.abacus.ai/v1",
            availableModels: ["gpt-4o"],
          },
          {
            provider: "custom-only",
            adapter: "openai",
            withDefaultModels: false,
            baseURL: null,
            availableModels: ["my-embed"],
          },
        ],
        [],
      ),
    ).toEqual([
      { provider: "openai", modelId: "gpt-4o", kinds: ["chat"] },
      {
        provider: "openai",
        modelId: "text-embedding-3-small",
        kinds: ["embedding"],
      },
      {
        provider: "openai",
        modelId: "text-embedding-3-large",
        kinds: ["embedding"],
      },
      {
        provider: "openai",
        modelId: "text-embedding-ada-002",
        kinds: ["embedding"],
      },
      { provider: "compatible", modelId: "gpt-4o", kinds: ["chat"] },
      { provider: "custom-only", modelId: "my-embed", kinds: ["embedding"] },
    ]);
  });
});

describe("kindCorrections", () => {
  const created = new Date("2026-12-02T10:00:00.000Z");
  const row = (modelId: string, kinds: string[], editedAfterMs = 0) => ({
    provider: "openai",
    modelId,
    kinds,
    createdAt: created,
    updatedAt: new Date(created.getTime() + editedAfterMs),
  });
  const connections = [
    {
      provider: "openai",
      adapter: "openai",
      availableModels: ["gpt-4o", "gpt-6-luna"],
    },
  ];

  it("corrects an entry nobody edited whose kinds still read chat", () => {
    expect(
      kindCorrections(connections, [
        row("gpt-6-luna", ["chat"], 5),
        row("gpt-4o", ["chat"], 5),
      ]),
    ).toEqual([
      {
        provider: "openai",
        modelId: "gpt-6-luna",
        kinds: ["chat", "decision"],
      },
    ]);
  });

  it("leaves an entry that was edited, or that already has other kinds", () => {
    expect(
      kindCorrections(connections, [
        row("gpt-6-luna", ["chat"], 60_000),
        row("gpt-4o", ["chat", "decision"], 5),
      ]),
    ).toEqual([]);
  });
});
