import type { Hex } from "viem";
import { describe, expect, it } from "vitest";

import {
  ENFORCER_GRAPH_ATOMS,
  ENFORCER_GRAPH_PREDICATES,
  PIN_THING,
  pinThing,
  planEnforcerGraph,
  type EnforcerGraphState,
  type PinRequest,
} from "./enforcer-graph";

const OF: Hex = `0x${"0f".repeat(32)}`;
const HAS_VOTING_ACCOUNT: Hex =
  "0x91f97f294ff358ba6a5111ead8b145313e35721b58b1fa71c90a6d738085595e";
const HAS_DELEGATION_MANAGER: Hex =
  "0xbc43dff9e1f9a03ac5a2d97fe35794c6178ccc68e240f11645b24a71ba507a87";
const DAO_TRIPLE: Hex = `0x${"da".repeat(32)}`;

/** A network that holds everything the deployment reads. */
const complete = (
  change: Partial<EnforcerGraphState> = {},
): EnforcerGraphState => ({
  chainId: 13579,
  named: { dao: true, organization: true },
  predicates: {
    of: OF,
    hasVotingAccountId: HAS_VOTING_ACCOUNT,
    hasDelegationManagerId: HAS_DELEGATION_MANAGER,
  },
  daoTriple: { id: DAO_TRIPLE, created: true },
  ...change,
});

describe("planEnforcerGraph", () => {
  it("has nothing to do when the network holds every term", () => {
    expect(planEnforcerGraph(complete())).toEqual({
      pin: [],
      createDaoTriple: false,
      problems: [],
    });
  });

  it("pins `of`, then creates the DAO triple, when `of` is missing", () => {
    const state = complete({
      predicates: { ...complete().predicates, of: null },
      daoTriple: null,
    });
    expect(planEnforcerGraph(state)).toEqual({
      pin: ["of"],
      createDaoTriple: true,
      problems: [],
    });
  });

  it("creates the DAO triple alone when its three atoms exist", () => {
    const state = complete({ daoTriple: { id: DAO_TRIPLE, created: false } });
    expect(planEnforcerGraph(state)).toEqual({
      pin: [],
      createDaoTriple: true,
      problems: [],
    });
  });

  it("pins the account predicates a network lacks, as mainnet does", () => {
    const state = complete({
      chainId: 1155,
      predicates: {
        of: null,
        hasVotingAccountId: null,
        hasDelegationManagerId: null,
      },
      daoTriple: null,
    });
    expect(planEnforcerGraph(state).pin).toEqual([
      "of",
      "hasVotingAccountId",
      "hasDelegationManagerId",
    ]);
  });

  it("stops when a named atom is not an atom on the chain", () => {
    const state = complete({ named: { dao: false, organization: true } });
    expect(planEnforcerGraph(state).problems).toEqual([
      `The DAO atom ${ENFORCER_GRAPH_ATOMS[13579].dao} is not an atom on chain 13579`,
    ]);
  });

  it("stops when the manifest names another account predicate than the graph", () => {
    const other: Hex = `0x${"01".repeat(32)}`;
    const plan = planEnforcerGraph(complete(), {
      hasVotingAccountId: other,
      hasDelegationManagerId: HAS_DELEGATION_MANAGER,
    });
    expect(plan.problems).toEqual([
      `The manifest names ${other} for "has voting account", the graph ${HAS_VOTING_ACCOUNT}`,
    ]);
  });

  it("stops when the manifest names a predicate the graph does not hold", () => {
    const state = complete({
      predicates: { ...complete().predicates, hasDelegationManagerId: null },
    });
    const plan = planEnforcerGraph(state, {
      hasDelegationManagerId: HAS_DELEGATION_MANAGER,
    });
    expect(plan.problems).toEqual([
      `The manifest names ${HAS_DELEGATION_MANAGER} for "has delegation manager", the graph none`,
    ]);
  });

  it("stops when the manifest names another DAO level than the triple", () => {
    const deployed: Hex = `0x${"de".repeat(32)}`;
    expect(planEnforcerGraph(complete(), { daoId: deployed }).problems).toEqual(
      [
        `The manifest names ${deployed} for the DAO level, the graph ${DAO_TRIPLE}`,
      ],
    );
  });

  it("compares the manifest's ids with the graph's whatever their case", () => {
    const plan = planEnforcerGraph(complete(), {
      hasVotingAccountId: HAS_VOTING_ACCOUNT.toUpperCase().replace(
        "0X",
        "0x",
      ) as Hex,
      daoId: DAO_TRIPLE,
    });
    expect(plan.problems).toEqual([]);
  });
});

describe("ENFORCER_GRAPH_ATOMS", () => {
  it("names one DAO atom on both networks and each network's intuition.box", () => {
    expect(ENFORCER_GRAPH_ATOMS[13579].dao).toBe(
      ENFORCER_GRAPH_ATOMS[1155].dao,
    );
    expect(ENFORCER_GRAPH_ATOMS[13579].organization).not.toBe(
      ENFORCER_GRAPH_ATOMS[1155].organization,
    );
  });
});

describe("pinThing", () => {
  const answering =
    (answer: unknown): PinRequest =>
    async () =>
      answer as { pinThing: { uri: string } };

  it("sends every field of the Thing and returns its ipfs uri", async () => {
    const sent: unknown[] = [];
    const request: PinRequest = async (query, variables, url) => {
      sent.push({ query, variables, url });
      return { pinThing: { uri: "ipfs://bafkreiexample" } };
    };
    const uri = await pinThing(
      ENFORCER_GRAPH_PREDICATES.of,
      "https://testnet.intuition.sh/v1/graphql",
      request,
    );
    expect(uri).toBe("ipfs://bafkreiexample");
    expect(sent).toEqual([
      {
        query: PIN_THING,
        variables: {
          name: "of",
          description: ENFORCER_GRAPH_PREDICATES.of.description,
          image: "",
          url: "",
        },
        url: "https://testnet.intuition.sh/v1/graphql",
      },
    ]);
  });

  it("refuses an answer that is not an ipfs uri", async () => {
    await expect(
      pinThing(
        ENFORCER_GRAPH_PREDICATES.of,
        "https://mainnet.intuition.sh/v1/graphql",
        answering({ pinThing: { uri: "https://example.org/of.json" } }),
      ),
    ).rejects.toThrow('Pinning "of" returned no ipfs:// uri');
  });

  it("refuses an empty answer", async () => {
    await expect(
      pinThing(
        ENFORCER_GRAPH_PREDICATES.of,
        "https://mainnet.intuition.sh/v1/graphql",
        answering({ pinThing: null }),
      ),
    ).rejects.toThrow('Pinning "of" returned no ipfs:// uri');
  });
});
