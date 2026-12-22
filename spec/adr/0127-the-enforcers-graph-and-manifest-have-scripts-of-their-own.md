# 0127 — The enforcer's graph and its manifest have scripts of their own

**Status:** Proposed (Claude, 2026-12-22)
**Date:** 2026-12-22
**Follows:** 0126 (the enforcer is deployed by the Foundry script only), 0112 (the DAO level),
0119 (the deploy script)
**Details:** `packages/core/scripts/setup-enforcer-graph.ts`,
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

- **`setup-enforcer-graph.ts` sets up what the enforcer reads from the graph**, on testnet or on
  mainnet: the DAO's triple, with the `of` atom created when it is missing, and the two
  predicates.
  - Each atom is the one the app finds by its label (`findCanonicalAtomByLabel`), or a pinned
    Thing it creates.
  - Where the network has a manifest, every id it names must match: the script stops on a
    difference.
  - It prints the term ids the deploy script reads.
  - It runs dry unless told to send. OWS signs each transaction without broadcasting it, and the
    script checks the recovered signer before it sends anything.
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
