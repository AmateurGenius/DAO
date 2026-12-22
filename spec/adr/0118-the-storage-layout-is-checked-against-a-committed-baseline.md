# 0118 — The storage layout is checked against a committed baseline and a slot test

**Status:** Proposed (Claude, 2026-12-22)
**Date:** 2026-12-22
**Details:** `contracts/storage-layout/QuestVoteEnforcer.json`, `contracts/storage-layout/check.sh`,
`contracts/test/QuestVoteEnforcer.layout.t.sol`, ADRs 0110, 0114

## Context

ADR 0110 asks CI to compare the storage layout between versions. `forge inspect QuestVoteEnforcer
storageLayout` lists sequential variables only: it shows none for the enforcer, whose state is in
ERC-7201 namespaces (ADR 0114), and it says nothing about a namespaced struct. A version can
break the storage in two ways: declare a variable outside the namespaces, or move, retype or
remove a member of `QuestVoteEnforcerStorage`.

## Decision

- **Sequential storage**: `contracts/storage-layout/QuestVoteEnforcer.json` holds the output of
  `forge inspect QuestVoteEnforcer storageLayout --json`, an empty layout.
  `contracts/storage-layout/check.sh` regenerates it and diffs it with the baseline; it exits 1 on
  any difference. It is the one command for CI to run; wiring it into CI is a separate change.
- **The namespace**: a Foundry test recomputes the ERC-7201 slot from the id and reads each
  member with `vm.load` on an initialized proxy, mappings through
  `keccak256(abi.encode(key, slot))`. It also reads the OpenZeppelin parents in their own
  namespaces, checks that no other namespace or ERC-1967 slot falls inside the enforcer's 11
  slots, and that the implementation holds no state.
- `slither-check-upgradeability` runs on the implementation against the next version; its triage
  is in `contracts/SECURITY_REVIEW.md`.

## Alternatives considered

- **OpenZeppelin's upgrades plugin** (`@openzeppelin/foundry-upgrades`): it validates namespaced
  layouts, but runs Node through `ffi` and needs extra build outputs, which this Foundry project
  does not enable.
- **The baseline alone**: it cannot see a change inside the namespace.

## Consequences

- A version that appends a member updates the slot test and `MEMBER_SLOTS`; one that moves a
  member fails the test.
- A version that adds a parent with sequential storage fails `check.sh`.
