import { describe, expect, it } from "vitest";

import {
  attributeUsage,
  type UsageEntry,
  type UsageRow,
} from "@/src/features/model-registry/attributeUsage";

const day = (n: number) => new Date(`2026-01-0${n}T00:00:00Z`);
const row = (
  providedModelName: string,
  generations: number,
  lastUsed = day(1),
  pricingModelId = "price",
): UsageRow => ({ pricingModelId, providedModelName, generations, lastUsed });

const base: UsageEntry = {
  id: "base",
  modelId: "gpt-4o",
  pricingModelId: "price",
};
const dated: UsageEntry = {
  id: "dated",
  modelId: "gpt-4o-2024-08-06",
  pricingModelId: "price",
};

describe("attributeUsage", () => {
  it("gives a generation only to the entry whose model id is its model name", () => {
    const usage = attributeUsage({
      entries: [base, dated],
      rows: [row("gpt-4o", 10, day(2)), row("gpt-4o-2024-08-06", 3, day(5))],
    });
    expect(usage.base).toMatchObject({
      lastUsed: day(2),
      generationsInWindow: 10,
    });
    expect(usage.dated).toMatchObject({
      lastUsed: day(5),
      generationsInWindow: 3,
    });
  });

  it("shares generations of an unregistered variant between the entries on that definition", () => {
    const usage = attributeUsage({
      entries: [base, dated],
      rows: [row("gpt-4o-2025-01-01", 4)],
    });
    expect(usage.base.generationsInWindow).toBe(4);
    expect(usage.dated.generationsInWindow).toBe(4);
  });

  it("reports every entry that has a definition", () => {
    const unpriced: UsageEntry = {
      id: "x",
      modelId: "x",
      pricingModelId: null,
    };
    const usage = attributeUsage({
      entries: [base, dated, unpriced],
      rows: [row("gpt-4o", 10), row("gpt-4o-2024-08-06", 3)],
    });
    expect(Object.keys(usage).sort()).toEqual(["base", "dated"]);
  });

  it("leaves out an entry without a definition and reports zero for one without generations", () => {
    const unpriced: UsageEntry = {
      id: "x",
      modelId: "x",
      pricingModelId: null,
    };
    const usage = attributeUsage({
      entries: [base, unpriced],
      rows: [],
    });
    expect(usage).toEqual({
      base: { lastUsed: null, generationsInWindow: 0, otherModelNames: [] },
    });
  });

  it("lists the model names of the other entries on the same definition, which the entry does not count", () => {
    const unrelated: UsageEntry = {
      id: "unrelated",
      modelId: "claude",
      pricingModelId: "other-price",
    };
    const unpriced: UsageEntry = {
      id: "unpriced",
      modelId: "no-price",
      pricingModelId: null,
    };
    const usage = attributeUsage({
      entries: [base, dated, unrelated, unpriced],
      rows: [],
    });

    expect(usage.base?.otherModelNames).toEqual(["gpt-4o-2024-08-06"]);
    expect(usage.dated?.otherModelNames).toEqual(["gpt-4o"]);
    expect(usage.unrelated?.otherModelNames).toEqual([]);
    expect(usage.unpriced).toBeUndefined();
  });

  it("keeps what an entry's link filters out in step with what its count leaves out", () => {
    const third: UsageEntry = {
      id: "third",
      modelId: "gpt-4o-mini-alias",
      pricingModelId: "price",
    };
    const entries = [base, dated, third];
    const rows = [
      row("gpt-4o", 10),
      row("gpt-4o-2024-08-06", 3),
      row("gpt-4o-2024-11-20", 7), // registered by no entry: every entry counts it
    ];
    const usage = attributeUsage({ entries, rows });

    for (const entry of entries) {
      // The link opens the definition's generations without the names in `otherModelNames`.
      const shownByLink = rows
        .filter(
          (r) => !usage[entry.id].otherModelNames.includes(r.providedModelName),
        )
        .reduce((sum, r) => sum + r.generations, 0);
      expect(shownByLink).toBe(usage[entry.id].generationsInWindow);
    }
  });
});
