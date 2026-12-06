import { render, screen } from "@testing-library/react";

import { LayerProvider } from "@/src/context/LayerContext/LayerContext";
import { createEvaluatorSetupStore } from "@/src/features/evals/v2/store/evaluatorSetupStore/evaluatorSetupStore";
import { EvaluatorSetupStoreProvider } from "@/src/features/evals/v2/store/evaluatorSetupStore/EvaluatorSetupStoreProvider";
import { DecisionModelSelector } from "./DecisionModelSelector";

const connection = vi.hoisted(() => ({
  provider: "jev",
  adapter: "typesafe",
  withDefaultModels: true,
  customModels: [] as string[],
}));

// The decision models the registry offers; null leaves the connections' own list.
const registry = vi.hoisted(() => ({
  groups: null as Array<[string, string[]]> | null,
}));

vi.mock("@/src/features/model-registry/hooks/useRegistryJudgeModels", () => ({
  useRegistryJudgeModels: () => ({
    models: registry.groups
      ? {
          providerGroups: registry.groups,
          modelLabel: (_: string, m: string) => m,
        }
      : null,
    isPending: false,
  }),
}));

// The registry badge is tested with the badge; here the model has no registry match.
vi.mock("@/src/features/model-registry/hooks/useRegistryModelMatches", () => ({
  useRegistryModelMatch: () => null,
}));

vi.mock("@/src/utils/api", () => ({
  api: {
    useUtils: () => ({}),
    llmApiKey: {
      effective: {
        useQuery: () => ({ isSuccess: true, data: { data: [connection] } }),
      },
    },
  },
}));

describe("DecisionModelSelector", () => {
  beforeAll(() => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
  });

  beforeEach(() => {
    registry.groups = null;
    connection.provider = "jev";
    connection.adapter = "typesafe";
    connection.withDefaultModels = true;
    connection.customModels = [];
  });

  const renderWithSelectedModel = (model: string) => {
    const store = createEvaluatorSetupStore({
      initialEvaluator: null,
      initialType: "DECISION_MODEL",
      mode: "edit",
    });
    store.getState().actions.selectModel({ provider: "jev", model });

    render(
      <EvaluatorSetupStoreProvider store={store}>
        <DecisionModelSelector
          projectId="project"
          onConfigureProviders={vi.fn()}
        />
      </EvaluatorSetupStoreProvider>,
      { wrapper: LayerProvider },
    );

    return screen.getByRole("button");
  };

  it("selects gpt-6-luna when nothing is selected and the connection offers it", () => {
    connection.provider = "openai";
    connection.adapter = "openai";
    const store = createEvaluatorSetupStore({
      initialEvaluator: null,
      initialType: "DECISION_MODEL",
      mode: "create",
    });

    render(
      <EvaluatorSetupStoreProvider store={store}>
        <DecisionModelSelector
          projectId="project"
          onConfigureProviders={vi.fn()}
        />
      </EvaluatorSetupStoreProvider>,
      { wrapper: LayerProvider },
    );

    expect(screen.getByRole("button")).toHaveTextContent("openai / gpt-6-luna");
    expect(store.getState().selectedModel).toBeNull();
  });

  it.each([
    ["lists only default models", true],
    ["lists no models", false],
  ])(
    "shows the evaluator's model when its connection %s",
    (_, withDefaultModels) => {
      connection.withDefaultModels = withDefaultModels;

      expect(renderWithSelectedModel("jev-1.13.0")).toHaveTextContent(
        "jev / jev-1.13.0",
      );
    },
  );

  // Duplicate option values make Radix check both rows and render both labels
  // in the trigger.
  it.each([
    ["is also a default model", true, ["jev-latest"]],
    ["is listed twice", false, ["jev-latest", "jev-latest"]],
  ])(
    "lists a custom model once when it %s",
    (_, withDefaultModels, customModels) => {
      connection.withDefaultModels = withDefaultModels;
      connection.customModels = customModels;

      expect(renderWithSelectedModel("jev-latest").textContent).toBe(
        "jev / jev-latest",
      );
    },
  );

  it("explains when the evaluator's connection cannot run decision models", () => {
    connection.adapter = "anthropic";

    renderWithSelectedModel("claude-sonnet-5");

    expect(
      screen.getByText(/"jev" is not a decision-model connection/),
    ).toBeInTheDocument();
  });

  it("offers no default model that the registry does not list as a decision model", () => {
    connection.provider = "openai";
    connection.adapter = "openai";
    registry.groups = [["openai", ["some-other-model"]]];
    const store = createEvaluatorSetupStore({
      initialEvaluator: null,
      initialType: "DECISION_MODEL",
      mode: "create",
    });

    render(
      <EvaluatorSetupStoreProvider store={store}>
        <DecisionModelSelector
          projectId="project"
          onConfigureProviders={vi.fn()}
        />
      </EvaluatorSetupStoreProvider>,
      { wrapper: LayerProvider },
    );

    expect(screen.getByRole("button")).not.toHaveTextContent("gpt-6-luna");
  });
});
