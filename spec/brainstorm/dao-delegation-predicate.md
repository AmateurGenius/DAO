# Proposal: the predicate between domain levels

**Status:** proposal, 2026-12-20. Not accepted. Related: issue #73,
`spec/plan/dao-delegation-domain.md`, ADR 0031.

## The question

The DAO delegation plan makes the domains a fixed tree:

```
(DAO, of, intuition.box)        depth 0
└── Quests                      depth 1
    └── Quest #1                depth 2
        └── entries             (entry, best of, Quest #1)
```

The predicate that links the levels is open. The choice must be made before the mainnet
deployment because it becomes an immutable (`PART_OF_ID` if the predicate changes). It also
affects how the graph is read, how the enforcer checks a delegation, and how future values
and budget lines are scoped.

The options seen so far are:

- **A. `best of` everywhere.** Use `best of` for the domain links too.
- **B. `is part of` for domains, `best of` kept for entries.** Recommended below.

## Option A: `best of` everywhere

The domain links become `(Quests, best of, DAO)` and `(quest, best of, Quests)`. Entries
stay `(entry, best of, quest)`.

**Graph reading.** `best of` is a ranking or choice relation: it says one thing was chosen
over others. A quest is not "best of" the Quests collection; it is a member or part of it.
Using `best of` for containment mixes two meanings. If a node can have several `best of`
parents, a quest may belong to several domains, and the scope depends on which edges exist.
If the contract pins the DAO and Quests ids, a user-created edge cannot widen a fixed scope,
but the semantic mismatch remains for readers and for future content types.

**Enforcer.** The contract would check `(quest, BEST_OF_ID, Quests_ID)` and
`(Quests_ID, BEST_OF_ID, DAO_ID)`, alongside `BEST_OF_ID` for entries. That is two uses of
one predicate with different meanings. The check is mechanically simple, but the code and
the docs have to explain that `best of` means "is a member of" at one level and "was chosen
as an entry" at another.

**Future values and budget lines.** Values and budget lines are naturally parts of a domain
or quest. `best of` would say a budget line was chosen over another line, which is a choice,
not containment. It would also make every line a candidate "best of" its parent, which is
not the intended hierarchy. `best of` is the right predicate for entries and proposals,
where people compete and vote; it is the wrong predicate for containment.

**Migration.** Existing quests are linked `(quest, best of, Intuition.box Quest)`. Keeping
`best of` avoids new triples for the quest→collection link. But the DAO→Quests link and any
future domain links still need a decision, and the semantic mismatch stays.

## Option B: `is part of` for domains, `best of` kept for entries

The domain links become `(Quests, PART_OF_ID, DAO)` and `(quest, PART_OF_ID, Quests)`.
Entries stay `(entry, best of, quest)`. `PART_OF_ID` is a new immutable.

**Graph reading.** `is part of` expresses containment and hierarchy. It matches the tree in
the plan: a quest is part of Quests, Quests is part of the DAO. A single-parent tree makes
the ancestor query deterministic: the domain of a quest is its `is part of` parent, then
that parent's parent, and so on. If the DAO later needs a domain with multiple parents,
the graph can carry multiple `is part of` edges, but the enforcer must define the traversal
and cycle rule; the first deployment should keep the fixed single-parent tree.

**Enforcer.** The contract checks the fixed `DAO_ID` and `Quests_ID`, then
`(quest, PART_OF_ID, Quests_ID)` and `(Quests_ID, PART_OF_ID, DAO_ID)`. Entries still use
`BEST_OF_ID` to their quest. A delegation on the DAO works for every quest in the tree; on
Quests, every quest; on one quest, that quest only. The check has one predicate per meaning:
containment for domains, contest for entries. A user-created `(quest, PART_OF_ID, X)` must
not widen a fixed domain; the fixed ids and depth rule from ADR 0031 continue to apply.

**Future values and budget lines.** Values and budget lines can be claimed with `is part of`
against the domain or quest they belong to. That fits the intent: this fee is part of this
domain; this budget line is part of this quest. `best of` remains for choices among entries
and proposals. Later, a values domain can be added without overloading the entry predicate.

**Migration.** Existing quests need `(quest, PART_OF_ID, Quests)` triples. The existing
`(quest, best of, Intuition.box Quest)` link can stay as provenance, but it must not be used
for scope. If the contract deploys with `PART_OF_ID`, the enforcer address changes unless a
proxy is used; the plan already defers the redeploy until the delegation-account rework, so
the predicate change should be combined with that one redeploy. The migration must quantify
which quests and delegations are affected and whether old signatures need re-signing. A
proxy upgrade does not solve semantic continuity: it keeps the address, not the meaning.

## Why B is the better default

- It keeps the two meanings separate: containment for domains, contest for entries.
- It matches the fixed tree and makes scope deterministic.
- It fits future values and budget lines, which are parts of domains, not winners of contests.
- It avoids overloading `best of` with a hierarchy meaning that readers and the enforcer
  would have to reinterpret.
- The cost is new triples and a new immutable, plus a migration/backfill plan. That is
  smaller than the long-term cost of a hierarchy encoded as a contest.

## What B does not decide

- Whether the first deployment allows a single parent only. Recommendation: yes, a fixed
  single-parent tree; multi-parent domains later, with an explicit traversal rule.
- How existing `(quest, best of, Quests)` links are backfilled. Recommendation: add
  `is part of` triples for every quest, keep the old link for provenance, and test that the
  old link alone does not grant scope.
- Whether the DAO level is `(DAO, of, intuition.box)` or a separate `DAO` atom. The plan
  already fixes the former; this proposal does not change it.

## Recommendation

Adopt B: `is part of` for domain levels, `best of` for entries. Add `PART_OF_ID`, write a
new ADR that supersedes ADR 0031 in part, update the domain plan and `inDomain`, backfill
the triples, and combine the change with the deferred enforcer redeploy/delegation-account
rework. Test: a delegation on the DAO votes on every quest; on Quests, every quest; on one
quest, only that quest; a user-created `best of` or `is part of` edge outside the fixed tree
does not widen scope; an old `best of` link does not grant domain scope; and a delegation
signed before the change is re-checked under the new semantics.

## Open questions

1. Single-parent tree or explicit multi-parent DAG for the first deployment?
2. How many quests and delegations need backfill or re-signing?
3. Does the DAO level remain `(DAO, of, intuition.box)`, or does it become a separate atom?
4. Who approves the predicate before mainnet: the DAO team, the lead, or a vote?