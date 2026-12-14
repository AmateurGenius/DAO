import { sumUsd, toHoldings } from "@intuition-box/core/treasury/holdings";
import {
  SAFES,
  TOKENS,
  safeTransfersUrl,
  type Safe,
  type SafeKey,
  type TokenSymbol,
} from "@intuition-box/core/treasury/safes";
import {
  coveredSince,
  mergeTransfers,
  monthlyFlows,
  toTransfers,
} from "@intuition-box/core/treasury/transfers";
import { erc20Abi, multicall3Abi, parseAbi, type Address } from "viem";

import { mainnetClient } from "@/intuition/viem.server";
import { getEthPrice } from "@/lib/pricefeeds";

import type { Treasury, TreasurySafe } from "./types";

/**
 * Reads the DAO's two Safes for the Treasury page: signers and balances from
 * Ethereum, recent transfers from the Safe Transaction Service. Each part is
 * read and remembered on its own, so one that fails costs the page a sentence
 * in `errors`, never the whole answer.
 */

const CHAIN_TTL_MS = 5 * 60_000;
// The service gives 5,000 keyless requests per 30 days: one read per Safe
// every 30 minutes is 2,880, whatever the number of visitors.
const TRANSFERS_TTL_MS = 30 * 60_000;
/** After a failed read, how long before asking again: a source that is down is not hammered. */
const RETRY_MS = 60_000;
const FETCH_TIMEOUT_MS = 10_000;

const safeAbi = parseAbi([
  "function getOwners() view returns (address[])",
  "function getThreshold() view returns (uint256)",
]);

interface Slot<T> {
  data?: T;
  /** Whether the last read failed. */
  isStale: boolean;
  /** No new read before this time. */
  freshUntil: number;
  pending?: Promise<void>;
}

interface Remembered<T> {
  /** The last good answer, however old. `undefined` when there never was one. */
  data: T | undefined;
  /** Whether the last read failed, so `data` is older than it should be. */
  isStale: boolean;
}

const slots = new Map<string, Slot<unknown>>();

/**
 * `read`'s answer, kept in memory for `ttlMs`. When a read fails the last
 * good answer is served, and the next read waits `RETRY_MS`. Visitors who
 * arrive during a read share it.
 */
async function remember<T>(
  key: string,
  ttlMs: number,
  read: () => Promise<T>,
): Promise<Remembered<T>> {
  // the map holds every slot as unknown: each key is only ever read as its own T
  const slot = (slots.get(key) ?? { isStale: false, freshUntil: 0 }) as Slot<T>;
  slots.set(key, slot);
  if (Date.now() >= slot.freshUntil) {
    slot.pending ??= read()
      .then((data) => {
        slot.data = data;
        slot.isStale = false;
        slot.freshUntil = Date.now() + ttlMs;
      })
      .catch((error: unknown) => {
        console.error(`Treasury: reading ${key} failed`, error);
        slot.isStale = true;
        slot.freshUntil = Date.now() + RETRY_MS;
      })
      .finally(() => {
        slot.pending = undefined;
      });
    await slot.pending;
  }
  return { data: slot.data, isStale: slot.isStale };
}

// ------------------------------------------------------------------ the chain

interface SafeOnChain {
  threshold: number | null;
  signers: Address[] | null;
  /** A token is missing when its balance could not be read. */
  balances: Partial<Record<TokenSymbol, bigint>>;
}

/** What one Safe needs from the chain, as calls for one multicall. */
const callsFor = (safe: Safe) => [
  { address: safe.address, abi: safeAbi, functionName: "getOwners" } as const,
  {
    address: safe.address,
    abi: safeAbi,
    functionName: "getThreshold",
  } as const,
  ...TOKENS.map((token) =>
    token.address === null
      ? ({
          // Multicall3 reads an ETH balance as a call, so it joins the batch
          address: mainnetClient.chain.contracts.multicall3.address,
          abi: multicall3Abi,
          functionName: "getEthBalance",
          args: [safe.address],
        } as const)
      : ({
          address: token.address,
          abi: erc20Abi,
          functionName: "balanceOf",
          args: [safe.address],
        } as const),
  ),
];

const CALLS_PER_SAFE = 2 + TOKENS.length;

/** Both Safes' signers, thresholds and balances, in one RPC request. */
async function readChain(): Promise<Record<SafeKey, SafeOnChain>> {
  const results = await mainnetClient.multicall({
    allowFailure: true,
    contracts: SAFES.flatMap(callsFor),
  });
  const entries = SAFES.map((safe, i) => {
    const [owners, threshold, ...balances] = results.slice(
      i * CALLS_PER_SAFE,
      (i + 1) * CALLS_PER_SAFE,
    );
    const onChain: SafeOnChain = {
      // the calls are a mixed list, so viem types each result as the union of
      // all of them: each cast names the type its own call returns
      signers:
        owners.status === "success" ? [...(owners.result as Address[])] : null,
      threshold:
        threshold.status === "success"
          ? Number(threshold.result as bigint)
          : null,
      balances: Object.fromEntries(
        TOKENS.flatMap((token, t) => {
          const balance = balances[t];
          return balance.status === "success"
            ? [[token.symbol, balance.result as bigint]]
            : [];
        }),
      ),
    };
    return [safe.key, onChain] as const;
  });
  // one entry per Safe was just built, which fromEntries cannot tell
  return Object.fromEntries(entries) as Record<SafeKey, SafeOnChain>;
}

async function readEthPrice(): Promise<number> {
  const price = Number(await getEthPrice());
  if (!Number.isFinite(price) || price <= 0)
    throw new Error("The ETH price feed answered with no usable price");
  return price;
}

// ------------------------------------------------------------------ the transfers

/** One Safe's latest transfers, as the service sends them: checked when used, since the ETH price changes. */
async function readTransfersPage(safe: Safe): Promise<unknown> {
  const response = await fetch(safeTransfersUrl(safe.address), {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok)
    throw new Error(`The Safe Transaction Service answered ${response.status}`);
  const page: unknown = await response.json();
  // thrown here, a wrong answer is not remembered over the last good one
  coveredSince(page);
  return page;
}

// ------------------------------------------------------------------ the whole

export async function getTreasury(): Promise<Treasury> {
  const errors: string[] = [];

  const [price, chain, ...pages] = await Promise.all([
    remember("the ETH price", CHAIN_TTL_MS, readEthPrice),
    remember("the Safes on Ethereum", CHAIN_TTL_MS, readChain),
    ...SAFES.map((safe) =>
      remember(`the ${safe.name} Safe's transfers`, TRANSFERS_TTL_MS, () =>
        readTransfersPage(safe),
      ),
    ),
  ]);

  // a price older than its five minutes is still closer to the truth than $0
  const ethPrice = price.data ?? null;
  if (ethPrice === null)
    errors.push("The ETH price could not be read, so ETH is counted at $0.");

  if (!chain.data)
    errors.push(
      "The Safes’ signers and balances could not be read from Ethereum.",
    );
  else if (chain.isStale)
    errors.push(
      "The Safes’ signers and balances could not be refreshed, so they may be out of date.",
    );

  const safes = SAFES.map((safe): TreasurySafe => {
    const onChain = chain.data?.[safe.key];
    if (onChain) {
      if (onChain.signers === null || onChain.threshold === null)
        errors.push(`The ${safe.name} Safe’s signers could not be read.`);
      for (const token of TOKENS)
        if (onChain.balances[token.symbol] === undefined)
          errors.push(
            `The ${safe.name} Safe’s ${token.symbol} balance could not be read.`,
          );
    }
    const holdings = toHoldings(onChain?.balances ?? {}, ethPrice);
    return {
      key: safe.key,
      name: safe.name,
      role: safe.role,
      address: safe.address,
      threshold: onChain?.threshold ?? null,
      signers: onChain?.signers ?? [],
      holdings,
      totalUsd: sumUsd(holdings),
    };
  });

  const lists = SAFES.map((safe, i) => {
    const page = pages[i];
    if (page.data === undefined) {
      errors.push(
        `The ${safe.name} Safe’s recent transfers could not be read.`,
      );
      return { transfers: [], since: null };
    }
    if (page.isStale)
      errors.push(
        `The ${safe.name} Safe’s recent transfers could not be refreshed, so they may be out of date.`,
      );
    return {
      transfers: toTransfers(page.data, safe, ethPrice),
      since: coveredSince(page.data),
    };
  });
  const transfers = mergeTransfers(lists.map((list) => list.transfers));
  // both lists are whole only from the later of the dates they go back to
  const transfersSince = lists.reduce<string | null>(
    (latest, { since }) =>
      since !== null && (latest === null || since > latest) ? since : latest,
    null,
  );

  return {
    readAt: new Date().toISOString(),
    ethPrice,
    totalUsd: sumUsd(safes.map((safe) => ({ usd: safe.totalUsd }))),
    safes,
    transfers,
    flows: monthlyFlows(transfers),
    transfersSince,
    errors,
  };
}
