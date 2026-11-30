// @vitest-environment node

import {
  modelFormDefaults,
  modelFormValuesFromPlayground,
  modelSubmitValues,
  NO_MODEL,
  unexposedModelParams,
  unexposedPlaygroundParams,
} from "./promptModelFormValues";

describe("modelSubmitValues", () => {
  it("drops typed params when the prompt has no model", () => {
    expect(
      modelSubmitValues({ registryModelId: NO_MODEL, modelTemperature: "0.5" }),
    ).toEqual({ registryModelId: null, modelParams: null });
  });

  it("sends null params when every override is blank", () => {
    expect(
      modelSubmitValues({ registryModelId: "model-1", modelTemperature: " " }),
    ).toEqual({ registryModelId: "model-1", modelParams: null });
  });

  it("sends only the overrides that were filled in, as numbers", () => {
    expect(
      modelSubmitValues({
        registryModelId: "model-1",
        modelTemperature: "0.2",
        modelMaxTokens: "512",
      }),
    ).toEqual({
      registryModelId: "model-1",
      modelParams: { temperature: 0.2, top_p: undefined, max_tokens: 512 },
    });
  });
});

describe("modelFormDefaults", () => {
  it("restores the model and params of an existing prompt version", () => {
    expect(
      modelFormDefaults({
        registryModelId: "model-1",
        modelParams: { temperature: 0.2, max_tokens: 512 },
      }),
    ).toEqual({
      registryModelId: "model-1",
      modelTemperature: "0.2",
      modelTopP: "",
      modelMaxTokens: "512",
    });
  });
});

describe("modelFormValuesFromPlayground", () => {
  it("keeps only the params the playground had enabled", () => {
    expect(
      modelFormValuesFromPlayground({
        registryModelId: "model-1",
        modelParams: {
          temperature: { value: 0.7, enabled: true },
          top_p: { value: 1, enabled: false },
          max_tokens: { value: 256, enabled: true },
        },
      }),
    ).toEqual({
      registryModelId: "model-1",
      modelTemperature: "0.7",
      modelTopP: "",
      modelMaxTokens: "256",
    });
  });

  it("leaves the form alone when the playground model is not in the registry", () => {
    expect(
      modelFormValuesFromPlayground({
        registryModelId: null,
        modelParams: { temperature: { value: 0.7, enabled: true } },
      }),
    ).toBeNull();
  });
});

describe("params the form has no field for", () => {
  const stored = {
    temperature: 0.2,
    maxReasoningTokens: 2048,
    providerOptions: { reasoning_effort: "high" },
  };

  it("takes the reasoning budget and provider options from a stored version, and nothing else", () => {
    expect(unexposedModelParams(stored)).toEqual({
      maxReasoningTokens: 2048,
      providerOptions: { reasoning_effort: "high" },
    });
    expect(unexposedModelParams({ temperature: 0.2 })).toEqual({});
    expect(unexposedModelParams(null)).toEqual({});
    expect(
      unexposedModelParams({ maxReasoningTokens: "not a number" }),
    ).toEqual({});
  });

  it("takes only what the playground had enabled", () => {
    expect(
      unexposedPlaygroundParams({
        maxReasoningTokens: { value: 1024, enabled: true },
        providerOptions: { value: { reasoning_effort: "low" }, enabled: false },
      }),
    ).toEqual({ maxReasoningTokens: 1024 });
    expect(unexposedPlaygroundParams(undefined)).toEqual({});
  });

  it("sends them back with the overrides the user typed, so a new version keeps them", () => {
    expect(
      modelSubmitValues(
        { registryModelId: "model-1", modelTemperature: "0.5" },
        unexposedModelParams(stored),
      ),
    ).toEqual({
      registryModelId: "model-1",
      modelParams: {
        temperature: 0.5,
        top_p: undefined,
        max_tokens: undefined,
        maxReasoningTokens: 2048,
        providerOptions: { reasoning_effort: "high" },
      },
    });
  });

  it("keeps them even when every visible override is blank, and never for a prompt without a model", () => {
    expect(
      modelSubmitValues(
        { registryModelId: "model-1" },
        { maxReasoningTokens: 2048 },
      ),
    ).toEqual({
      registryModelId: "model-1",
      modelParams: expect.objectContaining({ maxReasoningTokens: 2048 }),
    });
    expect(
      modelSubmitValues(
        { registryModelId: NO_MODEL },
        { maxReasoningTokens: 2048 },
      ),
    ).toEqual({ registryModelId: null, modelParams: null });
  });
});
