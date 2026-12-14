# The DAO's app: from Quest to intuition.box DAO

Status: plan, being built locally on `feat/dao` (user, 2026-12-12). Nothing is pushed or deployed.
Follows [brainstorm/dao-and-content-types.md](../brainstorm/dao-and-content-types.md), which made
the DAO the product and quests its first content type.

## What was asked

- The app is no longer called Quest, but DAO: quests are its first initiative.
- intuition.box members vote and decide everything: the values (see the `intuition-box/values`
  repository), the members, the budget (the split of the $10,000 a month).
- The treasury is shown. It is two Safe accounts on Ethereum: operations
  `0x39d84e41EAc6F94709d3715fe5E367F4e6B83f80` and treasury
  `0x8A22B3a864A382Bf6296c92766ed890A7C877C46`.
- The app is to be ready for `dao.intuition.box`.
- Work locally, push nothing, and file the decisions taken along the way. This is that file.

## What is built

| Area | Address | What it does |
|---|---|---|
| Home | `/` | The DAO's home: one card per area members decide, each with its figure |
| Quests | `/quests` | The quests list that was the home page |
| Values | `/values` | Propose a value, stake FOR or AGAINST, ranked by support |
| Members | `/members` | Unchanged |
| Budget | `/budget` | The split today, what moved each month, the lines members back |
| Treasury | `/treasury` | The two Safes: holdings, signers, recent transfers |
| Composer | `?new=value`, `?new=budget` | Two more types in the one editor |

## Decisions

Each one is mine (Claude), taken without the user in the room, and is open to change. The ones
marked **to confirm** change what members see or what goes on-chain.

### D1. The product's name is "intuition.box DAO" (to confirm)

The badge beside the wordmark reads "DAO", so the sidebar shows "intuition.box DAO". The browser
title, link previews, WalletConnect's app name and the login page say "intuition.box DAO". The
docs are "DAO docs". The brainstorm's open point 2 recommended "intuition.box" alone; the user
asked for "DAO", and the two together name both the organization and the app.

### D2. On-chain and published names keep the word Quest

Unchanged, as ADR 0098 did for the delegation account: the `Intuition.box Quest` list atom,
`best of`, `QuestVoteEnforcer`, the Quest publisher and its variables (`QUEST_PUBLISHER_*`,
`VITE_QUEST_ADMINS`), the names of pinned delegation documents, and the revert sentence that
names the collection. Renaming the list atom would cut off every quest, vote and delegation.
The GitHub repository stays `intuition-box/Quest` (the brainstorm's open point 9): renaming it
is the user's call.

### D3. The agent's setup prompt still says Quest

`apps/web/src/profile/agent-prompt.ts` names the skill's operation "agent setup for Quest" and
gives the profile's address under the label "Quest". The skill (`dao-agent-skill`) reads those
words. They change together with the skill, not here.

### D4. The site's address is one constant, `https://dao.intuition.box`

`SITE_URL` in `apps/web/src/root.tsx`. It only feeds link previews (`og:url`, `og:image`).
Nothing else in the app hard-codes its own address: the agent hand-over uses the page's origin.
Until DNS moves, previews shared from `quest.dao.intuition.box` point at the new address.

### D4b. A new link preview image

`apps/web/public/og.png` is redrawn in the old one's style: the logomark, "intuition.box DAO",
"Members decide its values, its members and its budget.", the five areas as pills, and
`dao.intuition.box`. It was rendered from an HTML page with headless Chrome, at 1200 by 630;
the page is not kept in the repository, as the old image's source was not.

### D5. The home page is the DAO's, the quests move to `/quests` (to confirm)

`/` shows what members decide, one card per area. The quests list keeps its page, at `/quests`,
which used to redirect to `/`. Links that meant "the quests" (`Browse quests`, the admin
redirect) now go to `/quests`. A link shared to `/` still lands on a page that leads to the
quests in one click.

### D6. A value is the claim `(value, is value of, intuition.box)` (to confirm)

- **The same shape as a membership**, `(account, is member of, intuition.box)`: the item is the
  subject, the DAO's atom the object. So the one vote list (`StakeDistribution`) shows values
  with no change, and the DAO's atom is found by the same labels as for members.
- **Not the shape of the `values` repository**, which is `(organization, has value, value)`.
  That repository is an unconfigured template on the old Base contracts (V1, numeric ids). It
  holds no intuition.box subject or predicate, and no intuition.box value exists on Intuition
  mainnet or testnet. Nothing on-chain has to be matched.
- **The one precedent on Intuition mainnet** is Sofia's five values, `(Sofia, has value, value)`.
  Following it would cost a second row layout in the vote list (the item as the object). If the
  ecosystem's shape matters more than the app's consistency, the change is one constant in
  `packages/core/src/dao/claims.ts` and a prop on the list.
- **A value is a pinned Thing** with a name (80 characters at most) and a description (600).
  Two people who write the same words get the same atom, so their stakes add up.

### D7. Anyone proposes and stakes; a stake is the vote (to confirm)

As for membership nominations: no gate on who proposes or who stakes, FOR or AGAINST, and the
list ranks by stake. This is weight by TRUST, not one member one voice. The quest vote counts
each member once; values and budget lines do not yet. Counting members' positions only needs
the positions of every member on every claim, which the list query does not read today.

### D8. No delegated vote on values or budget lines

A delegation's domain is the quest list or one quest, and `QuestVoteEnforcer` checks it. A
delegate cannot stake on a value for someone. That needs a contract change and its own plan
(the brainstorm's "What stays on-chain").

### D9. The budget's split today is written in the code, from the documentation

`packages/core/src/dao/budget.ts`: $10,000 a month, $6,000 to core contributors, $4,000 to
grants, bounties and missions. Source: intuition.box's docs (`content/docs/index.mdx`,
"Monthly funding: $10,000 USD", and `missions.mdx`). It is not on-chain. No source splits the
$4,000 further, so the page does not either.

- **The quest's part** is shown as "about $1,000": $250 a quest (the app's default reward) times
  four. No source says which line it comes out of, so the page does not place it in one.
- **No names and no per-person amounts.** The page says "core contributors".

### D10. Members back budget lines; their stakes give a split, as a signal (to confirm)

A budget line is the claim `(line, is budget line of, intuition.box)`, proposed and staked as a
value is. The page turns the stakes into a split: each line gets the part of the $10,000 that
its net support (FOR less AGAINST, never below zero) is of all lines' net support
(`signalSplit`). It is a signal to the Safes' signers, and the page says so: no transfer
follows a stake. Making it binding needs a rule members agree on, and a module on the Safe.

### D11. The treasury is read on the server, from Ethereum and the Safe Transaction Service

- **Balances, signers and thresholds** come from an Ethereum RPC, through the server's existing
  `mainnetClient`, kept five minutes in memory.
- **Transfers** come from the Safe Transaction Service, with no key. Its keyless quota is 5,000
  requests in 30 days, so each Safe's list is kept 30 minutes in memory, and the last good
  answer is served when a request fails.
- **Only ETH, USDC, USDT and DAI are counted.** Everything else in the Safes is spam. Stablecoins
  count at $1, ETH at the Chainlink price.
- **Transfers under $1 are dropped.** Attackers send dust from look-alike addresses after each
  payout, so that someone copies the wrong address from the history.
- **A transfer between the two Safes** is shown once, as internal, and counts in neither money
  in nor money out.
- **Signers are shown as addresses**, with no names.

### D12. `ALCHEMY_MAINNET_RPC_URL` matters more now

Without it the server uses viem's public Ethereum RPC, which is rate limited. The home page,
the budget and the treasury all read Ethereum. The pages still show when it fails (the figure
is left out, with a sentence), but production should set the variable.

### D13. A swap is neither money in nor money out

When one Safe has, in one transaction, a counted transfer out and a counted transfer in, the
two are an exchange of one token for another. They are listed, marked "Swap", and left out of
the monthly figures. Found on real data: on 2026-11-04 the Treasury Safe traded 10,010 USDT
for 10,000.46 USDC, which first showed November as $10,000 received and $16,907 paid out. The
rule goes by transaction, not by a contract's address, so any exchange is covered.

### D14. The treasury page shows who was paid, as addresses (to confirm)

"Recent transfers" lists each payment's counterparty address and transaction, as Etherscan
does. This is public on-chain, and it is what makes the page a check on the budget. It also
puts contributors' payment addresses one click from the DAO's home page. If that is too much,
the column can show the transaction only.

### D15. Only each Safe's latest 100 transfers are read

One request per Safe per half hour. The Operations Safe has more than 100, so months before
September 2026 are partial today, and the budget page lists only the months the history
covers in full. Reading a second page would fit the quota (about 4,300 requests in 30 days,
of 5,000), with little room left. A keyed Safe API account, or reading transfer events from
the RPC, removes the limit.

### D16. Each page has its own title, on top of the root's link preview tags

`apps/web/src/lib/page-meta.ts`. A route's `meta` replaces its parents' in React Router, so a
page that only set a title lost the preview image and the theme color. Values, Budget,
Treasury and Quests use it; the other pages still carry the root's title.

### D17. The docs follow

Three guide pages (values, budget, treasury), the front page and the guide's overview rewritten
around the areas, the product's name changed where it named the app, the two new claims in the
ontology page, and the deployment page's domain and Ethereum notes. The onboarding ("Get
started") keeps its chapters named "Quest" and "In Quest": it teaches the quests' delegation,
and its words are Saulo's to change.

## What the pages show today (2026-12-12)

Facts the new pages surface, worth knowing before they are public:

- **No funding has arrived since August.** The Safes received nothing from outside from
  September to December 2026; the last deposits seen are in August.
- **About $24,300 is held**: $1,947 in Operations, $22,371 in Treasury, in USDC and USDT.
- **Paid out**: $8,280 in September, $8,812 in October, $6,897 in November, $2,765 so far in
  December.
- **No value and no budget line exists yet**, on testnet or mainnet: both pages open empty.

### D18. Twenty values are seeded on testnet, for members to cut to ten

`packages/core/scripts/seed-values.ts`, run on 2026-12-13 on testnet 13579. Each value is a
pinned Thing and a claim `(value, is value of, intuition.box)` with 0.01 tTRUST FOR, from test
accounts 3, 4 and 5, which then back some of each other's, so the list opens with a ranking
(1 to 3 backers each). This settles D6's claim shape on testnet only: nothing is on mainnet.
Account 1 was meant to seed too; the testnet refused its transactions on a nonce fault
("too high" at 75, "too low" at 74), so account 5 took its place.

### D19. The values are voted on as a quest's entries are, with the perspective switcher

The values page shows a percentage on each value as soon as it loads, and the same
"Perspective" select as a quest's vote (`apps/web/src/dao/claim-vote.tsx`; the shared pieces
are in `apps/web/src/voting/`, and the quest vote uses them too):

- **Global**: each value's net stake as a part of all the stake on the values.
- **Intuition.box members**: one member, one vote, however much each staked: the average part
  of a member's vote the value got. This softens D7 (weight by TRUST) without changing it:
  both readings are one click apart, and neither binds anything yet.
- **My current vote**: with a wallet connected.

The members' vote counts stakes made by the members themselves: D8 still holds, a delegate
cannot vote on a value for someone. Budget lines keep their plain list for now.

## Not done

- **No transaction was sent.** Proposing a value or a budget line is covered by tests, not run
  on testnet 13579, which `CLAUDE.md` asks for before it ships.
- **Not looked at in a browser by a person.** See "Checks" below for what was.
- **The onboarding's words** ("Get started") still present Quest and its delegation, which is
  right for what it teaches, but its chapter titles say "Quest".
- **Deploy.** `dao.intuition.box` answers with a redirect to another site today. Pointing it at
  this app, and redirecting `quest.dao.intuition.box` to it, is done in DNS and Coolify.
- **Mainnet.** The app runs on testnet unless `VITE_DEPLOY_ENV=production`. There is no
  deployment manifest for mainnet 1155 (no enforcer there), so delegated votes do not work on
  mainnet yet. Values, budget lines and the treasury do not depend on it.

## Checks

Run on 2026-12-12, on the uncommitted working tree of `feat/dao`.

- **Passed**: `bun run lint`, `format:check`, `typecheck`, `build`, and the tests: core 931
  passed (74 skipped), web 316 passed. New tests cover the claims' rules, the signal split,
  the Safes' transfers (allowlist, dust, internal, swap, months), the server's reader, the
  propose form, and the Home, Values, Budget and Treasury pages.
- **Read from the live network**: the treasury reader, against Ethereum mainnet and the Safe
  Transaction Service. Its figures match a separate reading of the Safes.
- **Looked at, as screenshots from a temporary dev server on testnet, dark theme, no wallet**:
  Home, Budget, Treasury and the composer on a value at desktop width; Budget and Treasury in
  a 375 px frame, where the tables scroll inside their own box.
- **Not checked**: the light theme, keyboard use, a connected wallet, the vote list on a real
  value or budget line (none exists), the docs pages rendered, and any transaction.
