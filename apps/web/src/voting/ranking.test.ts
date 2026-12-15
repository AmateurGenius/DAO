import type { GetTriplesWithPositionsData } from "@intuition-box/core/intuition/queries";
import type { Standing } from "@intuition-box/core/quests/score-standings";
import { describe, expect, it } from "vitest";

import { globalRanking, membersRanking, pct } from "./ranking";

type Triple = GetTriplesWithPositionsData["triples"][number];

const triple = (id: string, pro: string, con: string) =>
  ({
    term_id: id,
    term: { vaults: [{ total_assets: pro }] },
    counter_term: { vaults: [{ total_assets: con }] },
  }) as unknown as Triple;

const standing = (tripleId: string, net: number) =>
  ({
    tripleId,
    net,
    memberFor: 5n,
    memberAgainst: 1n,
    membersFor: 2,
    membersAgainst: 1,
  }) as Standing;

describe("pct", () => {
  it("rounds toward 0, so shares never add up to more than 100", () => {
    expect(pct(1 / 3)).toBe(33.33);
    expect(pct(-2 / 3)).toBe(-66.66);
  });
});

describe("globalRanking", () => {
  it("orders the claims by net stake and gives each its part of all the stake", () => {
    const ranking = globalRanking([
      triple("0xa", "100", "0"),
      triple("0xb", "300", "0"),
      triple("0xc", "0", "100"),
    ]);
    expect(ranking.key).toBe("global");
    expect(ranking.order).toEqual(["0xb", "0xa", "0xc"]);
    expect(ranking.preset).toEqual({ "0xa": 20, "0xb": 60, "0xc": -20 });
  });

  it("leaves out a claim whose two sides cancel out", () => {
    expect(
      globalRanking([triple("0xa", "50", "50"), triple("0xb", "100", "0")])
        .preset,
    ).toEqual({ "0xb": 50 });
  });

  it("gives no percentage when nothing is staked", () => {
    expect(globalRanking([triple("0xa", "0", "0")]).preset).toEqual({});
  });
});

describe("membersRanking", () => {
  const standings = [standing("0xa", 1.5), standing("0xb", -0.5)];

  it("follows the standings and gives each claim the average part of a member's vote", () => {
    const ranking = membersRanking({
      standings,
      memberVoters: 2,
      isLoading: false,
    });
    expect(ranking.order).toEqual(["0xa", "0xb"]);
    expect(ranking.preset).toEqual({ "0xa": 75, "0xb": -25 });
    expect(ranking.stats?.get("0xa")).toEqual({
      tvlFor: 5n,
      tvlAgainst: 1n,
      numFor: 2,
      numAgainst: 1,
    });
  });

  it("gives no percentage while the members' positions load, or when no member voted", () => {
    expect(
      membersRanking({ standings, memberVoters: 2, isLoading: true }).preset,
    ).toBeUndefined();
    expect(
      membersRanking({ standings: [], memberVoters: 0, isLoading: false })
        .preset,
    ).toBeUndefined();
  });
});
