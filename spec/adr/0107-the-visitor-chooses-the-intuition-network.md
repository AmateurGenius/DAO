# 0107 — The visitor chooses the Intuition network

**Status:** Accepted (user, 2026-12-15)
**Date:** 2026-12-15
**Details:** `packages/core/src/intuition/network.ts`, `apps/web/src/lib/network.server.ts`,
`apps/web/src/components/network-switch.tsx`, `spec/plan/network-switch.md`

## Context

`VITE_DEPLOY_ENV` picked the Intuition network when the app was built. To publish on
dao.intuition.box with testnet as the default and mainnet within reach, the user chose one
deployment where each visitor picks the network, over two deployments, one per network.

## Decision

- The `intuition-network` cookie holds the visitor's choice, `testnet` or `mainnet`; testnet
  when it is missing or holds anything else.
- `INTUITION` reads the active network each time one of its fields is read. On the server, a
  middleware on the root route runs each request on its cookie's network
  (`AsyncLocalStorage`); in the browser, the cookie as the page loaded.
- Changing the network reloads the page, so no browser cache or client carries over.
- The server's Intuition client and MultiVault binding are one per network.
- Mainnet shows a warning on every page. The Quest publisher stays testnet only: mainnet has no
  `QuestVoteEnforcer` deployment, so it refuses there.
- `VITE_DEPLOY_ENV` no longer exists.

## Alternatives considered

- **Two deployments, one per network**: little code and no risk of mixing networks, but a
  second app to run and a second address. Not chosen by the user.

## Consequences

- A value copied from `INTUITION` at module load is right in the browser but frozen on the
  server: read the fields where they are used.
- On mainnet the DAO's lists are empty until its atoms and claims exist there.
