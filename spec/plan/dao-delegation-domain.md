# Plan: a delegation for the whole DAO

**Status:** plan, being built (user, 2026-12-15; ADR 0110, 2026-12-22): the contract change is built and tested, not deployed (ADR 0112); the predicate between levels is decided, read from the first upgrade (ADR 0120)

## Goal

A member can delegate their vote for the whole intuition.box DAO, not only for the quests. The
domains become a tree:

```
(DAO, of, intuition.box)        depth 0  every decision of the DAO (quests for now)
└── Intuition.box Quest          depth 1  every quest
    └── Quest #1                 depth 2  one quest
        └── entries              (entry, best of, Quest #1): the votes
```

- **The DAO** is the triple `(DAO, of, intuition.box)`, itself a term: it reuses the existing
  `intuition.box` atom (mainnet `0x2cf7…f34c`) inside it (user, 2026-12-15).
- **The quests** are the existing `Intuition.box Quest` atom (mainnet `0x70e9…9f6c`), the
  collection the quests are already filed under with `(quest, best of, Intuition.box Quest)`
  (user, 2026-12-22, ADR 0123). It replaces the new "Quests" atom planned on 2026-12-15.
- **A delegation on the DAO covers every kind of DAO vote** (user): quests now; values, budget
  lines and members later, when their enforcers exist and accept the same root.

## Decisions taken

| Decision                    | Choice                                                             |
| --------------------------- | ------------------------------------------------------------------ |
| Top of the tree             | the triple `(DAO, of, intuition.box)`                              |
| Middle level                | the existing `Intuition.box Quest` atom (ADR 0123)                 |
| DAO level's reach           | every DAO vote; the quest enforcer is the first to accept it       |
| Predicate linking the levels | decided (ADR 0120): `best of` from a quest to the quests; `is a subdomain of` between domains, the DAO at the root, read from the first upgrade |

## Contract change (`QuestVoteEnforcer`)

- `Config` gains `daoId`, read by `DAO_ID()`. The settings are set by `initialize`, run once by
  the deployment of the enforcer's proxy (ADR 0110). It refuses a zero `daoId` and one that is not
  a created term on the vault; the deploy script also requires a triple (ADR 0119).
- `_validateDomain` passes when the domain is `DAO_ID`, `COLLECTION_ID` (`Intuition.box Quest`)
  or the quest voted on. Any other domain still reverts `QuestNotInDomain` (ADR 0031 holds: no
  level comes from a triple anyone can create; the DAO and the collection are settings of the
  contract) (ADR 0112).
- The quest's membership in the collection stays a triple check
  `(quest, best of, Intuition.box Quest)` (`BEST_OF_ID`): `best of` stays the link of the quests
  (ADR 0120). This version reads no predicate between the collection and the DAO (step 1 of ADR
  0120). The first upgrade reads domains from the graph (step 2): every link between domains uses
  `is a subdomain of`, the DAO at the root, and counts only if a listed admin holds shares on it.
  The id of the `is a subdomain of` atom becomes a new setting of that version, which takes
  effect only after the Timelock's 7-day delay (ADR 0110). Its setup runs inside the scheduled
  upgrade and refuses any caller but the Timelock, so nobody else picks the predicate
  (`contracts/SECURITY_REVIEW.md`, upgrade procedure). Delegations name the proxy, so they keep
  working across the upgrade, those signed in step 1 with no new signature (ADR 0120).
- `DAO_ID` and `COLLECTION_ID` are in every delegation's signed terms: an upgrade that changes
  either stops the delegations that name the old id. Both are final at the mainnet deployment.
- Tests: a delegation on the DAO votes on any quest; on the collection, same; on one quest, that
  quest only; any other domain reverts, created or not, including a triple someone created that
  links a quest or the collection to the DAO (`contracts/test/QuestVoteEnforcer.t.sol`,
  `contracts/test/fork/QuestVoteEnforcer.fork.t.sol`).
- SECURITY_REVIEW.md: an addendum for the new domain, reviewed by the `contract-reviewer` pass.
- ADR 0112 supersedes 0031 in part (three fixed levels).

## App change

- Core: `inDomain` in `delegate-vote.ts` mirrors the contract; the manifest gains `daoId`.
- Delegations page and "My delegates": the scope choice becomes "The whole DAO" (default),
  "Every quest", or one quest. Graph and candidates read `daoId` beside `collectionId`.
- Testnet: redeploy the enforcer with the DAO triple and the testnet collection, re-seed, run the
  e2e scenarios (CLAUDE.md: a transaction flow runs on 13579 first).

## Mainnet setup (`packages/core/scripts/setup-mainnet.ts`)

- Atoms "DAO", "of"; triple `(DAO, of, intuition.box)`; no "Quests" atom (ADR 0123). The link
  `(Intuition.box Quest, is a subdomain of, DAO triple)` and its predicate atom belong to step 2
  of ADR 0120: this version reads neither. Then the enforcer with `daoId`, then quests 1 and 2
  (links to `intuition-box/quests`), schedules, rewards, the 20 values. Dry run, fork rehearsal,
  then send.

## Open

- **Decided by ADR 0120**: the predicate between levels. `best of` stays the link from a quest
  to the quests and from an entry to its quest; every link between domains uses
  `is a subdomain of`, the DAO at the root, read from the first upgrade.
- Whether a delegation on the whole DAO reaches a new domain by itself, or asks the member first
  (ADR 0120, issue #96).
- Whether values (and later budget lines, members) are claimed against the DAO triple rather than
  the `intuition.box` atom.

## Mainnet state (2026-12-15)

Sent from account 1 (`0x868f…Daf0`) with `setup-mainnet.ts --send`, 12 transactions, 7.54 TRUST,
**without the enforcer** (user: not before the demo):

- The ontology atoms `best of`, `Intuition.box Quest` (url: the quests repo), `starts_on`, `ends_on`.
- Quest 1 "Give actionable feedback" (2026-12-21 → 2026-12-27) and quest 2 "Implement a feedback"
  (2026-12-28 → 2027-01-03), linked to their files in `intuition-box/quests`, filed as
  `(quest, best of, Intuition.box Quest)`, schedules held by account 1, reward $250 (125/75/50).
- The 20 values, `(value, is value of, intuition.box)`, 0.01 TRUST FOR each.

The quests stay under `Intuition.box Quest` (ADR 0123): their `(quest, best of, Intuition.box
Quest)` claims are the collection check of every vote, and need no new claim.
