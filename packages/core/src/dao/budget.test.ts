import { describe, expect, it } from "vitest";

import {
  DOCUMENTED_SPLIT,
  MONTHLY_BUDGET_USD,
  questBudgetPerMonth,
  signalSplit,
} from "./budget";

describe("the documented split", () => {
  it("adds up to the monthly budget", () => {
    const total = DOCUMENTED_SPLIT.reduce((sum, line) => sum + line.usd, 0);
    expect(total).toBe(MONTHLY_BUDGET_USD);
  });

  it("counts four quests a month at $250", () => {
    expect(questBudgetPerMonth()).toBe(1_000);
  });
});

describe("signalSplit", () => {
  it("gives each line its part of the net support", () => {
    const split = signalSplit([
      { id: "a", for: 30, against: 0 },
      { id: "b", for: 10, against: 0 },
    ]);
    expect(split.map((line) => line.usd)).toEqual([7_500, 2_500]);
    expect(split[0].share).toBeCloseTo(0.75);
  });

  it("takes AGAINST off a line's support", () => {
    const split = signalSplit([
      { id: "a", for: 30, against: 20 },
      { id: "b", for: 10, against: 0 },
    ]);
    expect(split.map((line) => line.net)).toEqual([10, 10]);
    expect(split.map((line) => line.usd)).toEqual([5_000, 5_000]);
  });

  it("gives nothing to a line more opposed than backed", () => {
    const split = signalSplit([
      { id: "a", for: 5, against: 20 },
      { id: "b", for: 10, against: 0 },
    ]);
    expect(split.map((line) => line.usd)).toEqual([0, 10_000]);
  });

  it("shows no signal when nothing is backed", () => {
    const split = signalSplit([
      { id: "a", for: 0, against: 0 },
      { id: "b", for: 1, against: 3 },
    ]);
    expect(split.every((line) => line.share === 0 && line.usd === 0)).toBe(
      true,
    );
  });

  it("splits another budget when asked", () => {
    expect(signalSplit([{ id: "a", for: 1, against: 0 }], 4_000)[0].usd).toBe(
      4_000,
    );
  });
});
