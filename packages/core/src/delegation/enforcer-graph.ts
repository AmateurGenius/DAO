import type { Hex } from "viem";
import { z } from "zod";

import { gqlRequest } from "../intuition/graphql";
import {
  ACCOUNT_PREDICATE_LABELS,
  type AccountPredicates,
} from "./quest-vote-enforcer";

/**
 * What `QuestVoteEnforcer`'s deployment reads from the graph (ADR 0127): the
 * DAO level, the triple `(DAO, of, intuition.box)` (ADR 0112), and the two
 * predicates the publisher links accounts with.
 */

/**
 * The atoms the DAO triple joins, by term id on each network: labels are
 * shared by duplicates, so an id that must stay final is never looked up by
 * its label. Read on chain on 2026-12-22, data recomputed to the id (ADR 0127).
 */
export const ENFORCER_GRAPH_ATOMS = {
  13579: {
    dao: "0x5dc027fe54ecf0c80c68c69ee2875d8cde2fbd969387845a516016b2784b4b52",
    organization:
      "0x76e66fa5096a3217fef9a4835d3952adc0d51552d3c82b301a5956563d6b7783",
  },
  1155: {
    dao: "0x5dc027fe54ecf0c80c68c69ee2875d8cde2fbd969387845a516016b2784b4b52",
    organization:
      "0x2cf7041d688c5c89d3a3771388d500214ba46c74e91d45f1c40081693ff8f34c",
  },
} as const satisfies Record<number, { dao: Hex; organization: Hex }>;

export type EnforcerGraphChain = keyof typeof ENFORCER_GRAPH_ATOMS;

/** A Thing as the network's `pinThing` takes it: every field, `""` when empty. */
export interface PinnedThing {
  name: string;
  description: string;
  image: string;
  url: string;
}

/**
 * The predicates, found by their label as the Intuition skill finds a
 * predicate, or pinned as these Things. The account predicates keep the
 * fields they were pinned with on 13579, so mainnet gets the same content.
 */
export const ENFORCER_GRAPH_PREDICATES = {
  of: {
    name: "of",
    description:
      "Links a thing to the one it belongs to: (DAO, of, intuition.box) is intuition.box's DAO.",
    image: "",
    url: "",
  },
  hasVotingAccountId: {
    name: ACCOUNT_PREDICATE_LABELS.hasVotingAccountId,
    description:
      "Links a wallet to the Quest voting account that holds its delegation budget.",
    image: "",
    url: "",
  },
  hasDelegationManagerId: {
    name: ACCOUNT_PREDICATE_LABELS.hasDelegationManagerId,
    description:
      "Links a wallet to its signed manager link, which names its Quest delegation manager.",
    image: "",
    url: "",
  },
} as const satisfies Record<string, PinnedThing>;

export type EnforcerGraphPredicate = keyof typeof ENFORCER_GRAPH_PREDICATES;

/** The order in which a run pins and creates the predicates. */
export const ENFORCER_GRAPH_PREDICATE_KEYS: readonly EnforcerGraphPredicate[] =
  ["of", "hasVotingAccountId", "hasDelegationManagerId"];

/** What a network holds, read from the chain and the indexer. */
export interface EnforcerGraphState {
  chainId: EnforcerGraphChain;
  /** Whether each named atom is an atom on the chain. */
  named: { dao: boolean; organization: boolean };
  /** The atom each predicate's label resolves to, or null when there is none to use. */
  predicates: Record<EnforcerGraphPredicate, Hex | null>;
  /** The DAO triple once `of` exists: its id, and whether it is created. */
  daoTriple: { id: Hex; created: boolean } | null;
}

/** The ids a network's manifest already names, which the graph must match. */
export interface EnforcerGraphManifest extends Partial<
  Record<keyof AccountPredicates, Hex>
> {
  daoId?: Hex;
}

export interface EnforcerGraphPlan {
  /** The predicates to pin and create, in this order. */
  pin: EnforcerGraphPredicate[];
  /** Whether the DAO triple is created, after the predicates. */
  createDaoTriple: boolean;
  /** Each one stops the run before anything is sent. */
  problems: string[];
}

const NAMED_LABELS = { dao: "DAO", organization: "intuition.box" } as const;

const sameId = (a: Hex, b: Hex) => a.toLowerCase() === b.toLowerCase();

/** What a run creates on a network, or why it stops. */
export function planEnforcerGraph(
  state: EnforcerGraphState,
  manifest: EnforcerGraphManifest = {},
): EnforcerGraphPlan {
  const problems: string[] = [];
  for (const key of ["dao", "organization"] as const) {
    if (!state.named[key])
      problems.push(
        `The ${NAMED_LABELS[key]} atom ${ENFORCER_GRAPH_ATOMS[state.chainId][key]} is not an atom on chain ${state.chainId}`,
      );
  }
  for (const key of ["hasVotingAccountId", "hasDelegationManagerId"] as const) {
    const named = manifest[key];
    const found = state.predicates[key];
    if (named && (!found || !sameId(named, found)))
      problems.push(
        `The manifest names ${named} for "${ENFORCER_GRAPH_PREDICATES[key].name}", the graph ${found ?? "none"}`,
      );
  }
  if (
    manifest.daoId &&
    state.daoTriple &&
    !sameId(manifest.daoId, state.daoTriple.id)
  )
    problems.push(
      `The manifest names ${manifest.daoId} for the DAO level, the graph ${state.daoTriple.id}`,
    );
  return {
    pin: ENFORCER_GRAPH_PREDICATE_KEYS.filter(
      (key) => state.predicates[key] === null,
    ),
    createDaoTriple: !state.daoTriple?.created,
    problems,
  };
}

/** The Intuition skill's pin mutation: no key, the network's own indexer. */
export const PIN_THING = /* GraphQL */ `
  mutation pinThing(
    $name: String!
    $description: String!
    $image: String!
    $url: String!
  ) {
    pinThing(
      thing: {
        name: $name
        description: $description
        image: $image
        url: $url
      }
    ) {
      uri
    }
  }
`;

/** The network boundary `pinThing` crosses, `gqlRequest` unless a test stands in. */
export type PinRequest = (
  query: string,
  variables: PinnedThing,
  url: string,
) => Promise<unknown>;

const pinAnswer = z.object({
  pinThing: z.object({ uri: z.string().regex(/^ipfs:\/\/\S+$/) }),
});

/** Pins a Thing through the network's GraphQL endpoint and returns its `ipfs://` uri. */
export async function pinThing(
  thing: PinnedThing,
  graphqlUrl: string,
  request: PinRequest = (query, variables, url) =>
    gqlRequest(query, variables, url),
): Promise<string> {
  const answer = pinAnswer.safeParse(
    await request(
      PIN_THING,
      {
        name: thing.name,
        description: thing.description,
        image: thing.image,
        url: thing.url,
      },
      graphqlUrl,
    ),
  );
  if (!answer.success)
    throw new Error(`Pinning "${thing.name}" returned no ipfs:// uri`);
  return answer.data.pinThing.uri;
}
