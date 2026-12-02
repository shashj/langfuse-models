import { act, renderHook } from "@testing-library/react";
import { LLMAdapter } from "@langfuse/shared";
import { vi } from "vitest";

import { useModelParams } from "./useModelParams";

vi.mock("@/src/hooks/useProjectIdFromURL", () => ({
  default: () => "project-1",
}));

vi.mock("@/src/features/rbac/utils/checkProjectAccess", () => ({
  useHasProjectAccess: () => true,
}));

// The registry entries a connection can run. Both models, unless a test narrows them.
const registry = vi.hoisted(() => ({
  models: [
    { provider: "my-openai", modelId: "model-a", displayName: "model-a" },
    { provider: "my-openai", modelId: "model-b", displayName: "model-b" },
  ],
}));

// One OpenAI connection that lists both models. A new array on every call, as a query result
// that is refetched would be.
vi.mock("@/src/utils/api", () => ({
  api: {
    llmApiKey: {
      effective: {
        useQuery: () => ({
          data: {
            data: [
              {
                provider: "my-openai",
                adapter: "openai",
                customModels: ["model-a", "model-b"],
                withDefaultModels: false,
              },
            ],
          },
        }),
      },
    },
    modelRegistry: {
      listRunnable: {
        useQuery: () => ({ data: registry.models, isPending: false }),
      },
    },
  },
}));

const preset = (
  key: string,
  model: string,
  params?: { temperature?: number; max_tokens?: number },
) => ({
  selectionKey: key,
  provider: "my-openai",
  model,
  ...(params ? { params } : {}),
});

describe("useModelParams with a model that a form picks for the user", () => {
  it("starts from the picked model's own params, not the previous model's", () => {
    const { result, rerender } = renderHook(
      ({ model }) => useModelParams(undefined, { promptConfigModel: model }),
      {
        initialProps: {
          model: preset("registry:a", "model-a", {
            temperature: 0.2,
            max_tokens: 512,
          }),
        },
      },
    );
    expect(result.current.modelParams.temperature).toEqual({
      value: 0.2,
      enabled: true,
    });
    expect(result.current.modelParams.max_tokens.enabled).toBe(true);

    // A model that sets no defaults of its own.
    rerender({ model: preset("registry:b", "model-b") });

    expect(result.current.modelParams.model.value).toBe("model-b");
    expect(result.current.modelParams.temperature.enabled).toBe(false);
    expect(result.current.modelParams.max_tokens.enabled).toBe(false);
  });

  it("keeps what the user changed while the same model stays picked", () => {
    const { result, rerender } = renderHook(
      ({ model }) => useModelParams(undefined, { promptConfigModel: model }),
      { initialProps: { model: preset("registry:b", "model-b") } },
    );

    act(() => {
      result.current.updateModelParamValue("temperature", 0.9);
      result.current.setModelParamEnabled("temperature", true);
    });
    // The same pick, handed in again as a new object.
    rerender({ model: preset("registry:b", "model-b") });

    expect(result.current.modelParams.temperature).toEqual({
      value: 0.9,
      enabled: true,
    });
  });
});

describe("useModelParams offering the registry's models", () => {
  const onlyModelA = [
    { provider: "my-openai", modelId: "model-a", displayName: "model-a" },
  ];

  it("offers the models of the registry, not every model the connection lists", () => {
    registry.models = onlyModelA;
    const { result } = renderHook(() => useModelParams());

    expect(result.current.availableModels).toEqual(["model-a"]);
    expect(result.current.providerModelCombinations).toEqual([
      "my-openai: model-a",
    ]);
  });

  it("keeps a deprecated model in the list while it is the selected one", () => {
    registry.models = onlyModelA;
    const { result } = renderHook(() =>
      useModelParams(undefined, {
        initialModel: {
          provider: "my-openai",
          model: "model-b",
          adapter: LLMAdapter.OpenAI,
        },
      }),
    );

    expect(result.current.modelParams.model.value).toBe("model-b");
    expect(result.current.availableModels).toEqual(["model-a", "model-b"]);
  });
});
