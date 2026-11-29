import { describe, expect, it } from "vitest";

import { getConnectionProblem } from "@/src/features/model-registry/connectionProblem";

const entry = { displayName: "GPT-4o" };

describe("getConnectionProblem", () => {
  it("has nothing to say when a connection can run the model", () => {
    expect(
      getConnectionProblem({ ...entry, connection: "available" }),
    ).toBeNull();
  });

  it("names a missing connection and a model the connection does not list", () => {
    expect(
      getConnectionProblem({ ...entry, connection: "no_connection" }),
    ).toEqual({
      summary: "No LLM connection",
      reason: "GPT-4o has no LLM connection",
    });
    expect(
      getConnectionProblem({ ...entry, connection: "model_not_listed" }),
    ).toEqual({
      summary: "Not in the connection's model list",
      reason: "GPT-4o is not in its connection's model list",
    });
  });
});
