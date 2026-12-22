# 0127 — The enforcer's graph and its manifest have scripts of their own

**Status:** Proposed (Claude, 2026-12-22)
**Date:** 2026-12-22
**Follows:** 0126 (the enforcer is deployed by the Foundry script only), 0112 (the DAO level),
0119 (the deploy script)
**Details:** `packages/core/scripts/setup-enforcer-graph.ts`,
`packages/core/src/delegation/enforcer-graph.ts`,
`packages/core/scripts/write-enforcer-manifest.ts`,
`packages/core/src/delegation/enforcer-manifest.ts`, `packages/core/scripts/setup-mainnet.ts`

## Context

ADR 0126 leaves the graph to `setup-mainnet.ts` and fills the manifest from the chain.
`setup-mainnet.ts` is Jérémy's script for mainnet: the quests' ontology, the first quests with
their schedules and rewards, and the values. The enforcer's deployment needs more from the graph:
the DAO's triple `(DAO, of, intuition.box)` (ADR 0112), which neither network holds yet, and the
delegation accounts' predicates (`has voting account`, `has delegation manager`), which the
removed deployment step created. The rehearsal on testnet 13579 needs the DAO's triple too, and
`setup-mainnet.ts` runs on mainnet only.

## Decision

- **`setup-enforcer-graph.ts` sets up what the enforcer reads from the graph**, on one network
  per run, named with `--chain 13579` or `--chain 1155`, as the Intuition skill works on one
  network chosen explicitly: the DAO's triple, with the `of` atom created when it is missing,
  and the two predicates.
  - The triple's subject and object are named by term id, because an id that must stay final is
    never looked up by a label that duplicates can share (the skill: resolve by `term_id`):
    - `DAO` is `0x5dc027fe54ecf0c80c68c69ee2875d8cde2fbd969387845a516016b2784b4b52` on both
      networks: of the five atoms with that label, the most used, a Thing describing DAOs in
      general and tagging other DAOs;
    - `intuition.box` is `0x2cf7041d688c5c89d3a3771388d500214ba46c74e91d45f1c40081693ff8f34c` on
      1155, the plan's atom, and
      `0x76e66fa5096a3217fef9a4835d3952adc0d51552d3c82b301a5956563d6b7783` on 13579, the one of
      three that membership claims name;
    - on 2026-12-22, at block 12838493 on 1155 and 10250494 on 13579, `isAtom` is true for each,
      and `calculateAtomId` of each atom's data gives its id back.
  - The predicates `of`, `has voting account` and `has delegation manager` are found as the skill
    finds a predicate: by label, the most used atom that is not a plain string. A missing one is
    pinned as a Thing through the network's own GraphQL endpoint (`pinThing`, every field, `""`
    when empty, no key), then created at the creation cost. The account predicates keep the
    fields they were pinned with on 13579 on 2026-12-08, so mainnet gets the same content.
  - Where the network has a manifest, every id it names must match: the script stops on a
    difference.
  - It prints the DAO level's term id, `DAO_TERM_ID`, for the deploy script.
  - It runs dry unless told to send: it reads, simulates what it can from the signing wallet,
    and pins nothing. With `--send`, OWS signs each transaction without broadcasting it, at the
    wallet's own derivation index, and the script checks the recovered signer before it sends
    anything.
- **`setup-mainnet.ts` keeps the quests and the values.** It loses the enforcer's step and the
  manifest.
- **`write-enforcer-manifest.ts` writes the manifest from the deployment itself.**
  - It reads the addresses and the deploy block from Foundry's broadcast record of the deploy
    script.
  - It then reads the proxy's getters, its ERC-1967 implementation slot, and the Timelock's
    delay and roles.
  - It stops on any value that differs from the deploy script's: the vault, the
    DelegationManager, the offsets, a delay of 7 days, and the pauser as the Timelock's only
    proposer, canceller and executor.
  - It keeps the manifest's fields the deployment does not set, the publisher and the
    predicates, and records the commit Foundry deployed from (ADR 0118).

## Alternatives considered

- **The DAO's triple and the predicates in `setup-mainnet.ts`**: one script on mainnet, but it
  changes Jérémy's script beyond the enforcer's seam, and the testnet rehearsal would still need
  another way to create the triple.
- **The addresses copied from the deploy script's log**: ADR 0126 refuses values copied by hand.

## Consequences

- The mainnet deployment runs `setup-mainnet.ts`, `setup-enforcer-graph.ts`, the Foundry script,
  then `write-enforcer-manifest.ts`. The testnet rehearsal skips the first.
- The scripts sign with OWS in a third copy of the sign, check and send code, beside
  `setup-mainnet.ts` and `seed-testnet.ts`. One module for every script goes to FUTURE.md.
- `setup-enforcer-graph.ts` pins through the network's GraphQL endpoint, as the Intuition skill
  says, where `setup-mainnet.ts` and `seed-testnet.ts` pin through `pin.intuition.systems` with
  a key.
- On 2026-12-22 the dry runs found `of` and the DAO triple missing on both networks, and the
  account predicates missing on 1155 only. The wallet that creates them pays the creation costs:
  the mainnet run names a wallet that holds TRUST on 1155.
