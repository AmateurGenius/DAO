# QuestVoteEnforcer review — first pass, 2026-12-20

**Status:** first pass, not a final review. Scope: `contracts/src/QuestVoteEnforcer.sol`
(lines 260-542), `contracts/SECURITY_REVIEW.md`, and the existing unit/fork test names.
No new Critical/High/Medium is confirmed from this static read. The items below are
observations or tests to run; severity is marked only where the code and the review agree.

## What the existing review already covers

- L-1: `beforeHook` is public; a direct call can emit `DelegationUsed` with the caller as
  `delegationManager` and chosen wallet/redeemer/hash. Consumers must filter
  `delegationManager == 0xdb9B...7dB3` and pair with `RedeemedDelegation`.
- L-2: stale NatSpec about shared use and the owner path.
- L-3: SDK derivation drift; pin the vectors in an app test.
- I-1/I-2: tests that do not pin the revert reason/hash; invariants do not drive manager
  links.
- Multi-admin schedules: the redeemer may witness any listed admin-held schedule pair, so
  the window is the most permissive pair; the review says this relies on the app redeeming
  old schedule triples on reschedule. There is no on-chain guard.
- Own votes: no window, no cap, no use flag by design (ADR 0033). Late own votes are not in
  the resolution snapshot.

## First-pass observations

1. **Counter-triple acceptance vs the app/resolution (needs execution).**
   `_validateEntries` accepts the positive entry triple and its counter-triple
   (`getCounterIdFromTripleId`). The vault treats the counter as the same entry's stake, but
   the app standings and the resolution script may key on the positive triple. Test: on
   testnet, deposit through the counter-triple for an entry, run the resolution script, and
   compare with the app standings for the same quest. If the script misses the counter
   deposit, that is a real discrepancy; if it handles it, document the equivalence.
   Severity: potential Medium if payouts differ; currently unconfirmed.

2. **Multi-admin schedule witnesses (known design risk; test the app/contract split).**
   The contract accepts any listed admin-held start/end pair. If two admins hold different
   schedules, the redeemer can choose the permissive pair. Test: two admins hold different
   schedules; call with the permissive and restrictive witnesses; verify the app surfaces
   the conflict and asks the other admin to redeem (ADR 0075), and that the contract either
   rejects ambiguity or documents the permissive choice. This is a known risk, not a new
   finding. Severity: Medium if a vote lands outside the intended window; currently
   documented and unmitigated on-chain.

3. **Manager link with `delegate != terms.manager` or `ANY_DELEGATE` (L-1 extension).**
   The enforcer cannot see the link's `delegate`. A 128-byte manager link with a delegate
   other than `terms.manager`, redeemed by a non-manager, can take the delegated path with
   no use flag. Test: forge the link, redeem through a non-manager delegate, repeat on the
   same quest, and confirm the second redemption behavior. The review's fix is in the
   services step: build the link in one place with `delegate == terms.manager == the
   wallet's DM`, pin it with a vitest, and have the app refuse anything else. Severity:
   Low as documented; High only if the app can be made to sign such a link.

4. **Direct `beforeHook` calls and the event filter (L-1).**
   A direct call by a non-manager can emit `DelegationUsed` with `msg.sender` = caller.
   Test: call `beforeHook` directly with valid terms/args, confirm the event's
   `delegationManager` is the caller and that the manager's `_used` key is unchanged. Then
   confirm the resolution script filters the canonical manager and pairs with
   `RedeemedDelegation`. If the script does not, a fake event can pollute standings.
   Severity: Low for the contract (the real redemption still flags), Medium for the
   resolution pipeline if the filter is missing.

5. **`_used` key is `msg.sender` (manager), not `_delegator`.**
   For real redemptions through the DelegationManager, this is the manager, so different
   managers/delegation accounts do not share a flag. Test: two different managers redeeming
   the same delegation hash on the same quest; each should be able to use it once, and the
   same manager should be blocked on the second. If any app path calls `beforeHook` directly
   for execution, this key would be the caller and the assumption breaks. Severity: Low
   given the current manager-only redemption path; confirm no direct execution path.

6. **Own votes bypass window/cap/flag (by design).**
   `if (!delegated_) return` occurs before `_validateWindow` and the use flag. Own votes are
   deposits only, no window/cap/flag. Late own votes are allowed by the contract but are not
   in the resolution snapshot at or before the end second. Confirm the app/UX and docs state
   this, and that no UI encourages votes after the close. Severity: Info/by design; no code
   change unless the team wants own votes window-restricted.

## Test plan

- `forge test` for the unit suite; fix the local solc/toolchain first (the current
  `solc` on PATH is a Python wrapper that fails on this platform).
- Fork suites with `INTUITION_TESTNET_RPC` and a local anvil fork; run the existing
  enforcer, deploy and DelegationManager suites.
- Add: counter-triple deposit vs resolution/app standings; two-admin schedule witnesses
  (permissive/restrictive); manager link with `delegate != terms.manager` / `ANY_DELEGATE`;
  direct `beforeHook` event filter; two-manager `_used` keys; own vote after the close.
- `forge fmt --check`, `forge build`, and Slither if available. Record the delta against the
  2026-12-06 review.

## Next step

Post the confirmed results here with severity and, where possible, a failing test. Open a
draft PR with any test additions or a clear "no code change" note. The 48-hour claim window
closes 2026-12-22 09:50 UTC.