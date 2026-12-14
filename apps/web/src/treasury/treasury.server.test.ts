import { SAFES } from "@intuition-box/core/treasury/safes";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const multicall = vi.fn<() => Promise<unknown[]>>();
const getEthPrice = vi.fn<() => Promise<string>>();
const fetchMock = vi.fn<(url: string) => Promise<Response>>();

vi.mock("@/intuition/viem.server", () => ({
  mainnetClient: {
    multicall,
    chain: {
      contracts: {
        multicall3: { address: "0xcA11bde05977b3631167028862bE2a173976CA11" },
      },
    },
  },
}));
vi.mock("@/lib/pricefeeds", () => ({ getEthPrice }));

const [OPERATIONS, TREASURY] = SAFES;
const USDC = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";
const CONTRIBUTOR = "0x2222222222222222222222222222222222222222";
const SIGNERS = [1, 2, 3, 4, 5].map(
  (n) => `0x${n.toString(16).padStart(40, "0")}`,
);

const ok = (result: unknown) => ({ status: "success", result });
const failed = { status: "failure", error: new Error("reverted") };

/** One Safe's answers, in the order the calls are made: owners, threshold, then ETH, USDC, USDT, DAI. */
const safeResults = (signers: string[], threshold: bigint, usdc: bigint) => [
  ok(signers),
  ok(threshold),
  ok(0n),
  ok(usdc),
  ok(0n),
  ok(0n),
];

const CHAIN = [
  ...safeResults(SIGNERS.slice(0, 4), 2n, 1_947_000_000n),
  ...safeResults(SIGNERS, 3n, 5_381_000_000n),
];

const hash = (n: number) => `0x${n.toString(16).padStart(64, "0")}`;

const row = (n: number, from: string, to: string, value: string) => ({
  type: "ERC20_TRANSFER",
  executionDate: `2026-11-0${n}T10:00:00Z`,
  transactionHash: hash(n),
  from,
  to,
  value,
  tokenAddress: USDC,
  transferId: `e${hash(n).slice(2)}0`,
});

const REFILL = row(2, TREASURY.address, OPERATIONS.address, "2000000000");
const PAYOUT = row(3, OPERATIONS.address, CONTRIBUTOR, "1500000000");

const json = (results: unknown[]) =>
  Response.json({ count: results.length, next: null, results });

/** The Safe Transaction Service, answering each Safe with its own transfers. */
const serveTransfers = (url: string) =>
  Promise.resolve(
    url.includes(OPERATIONS.address) ? json([PAYOUT, REFILL]) : json([REFILL]),
  );

/** The module with empty caches, as after a server start. */
const freshGetTreasury = async () => {
  vi.resetModules();
  const { getTreasury } = await import("./treasury.server");
  return getTreasury;
};

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-12T14:00:00Z") });
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => {});
  multicall.mockReset().mockResolvedValue(CHAIN);
  getEthPrice.mockReset().mockResolvedValue("2000.5");
  fetchMock.mockReset().mockImplementation(serveTransfers);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("getTreasury: the DAO's two Safes, each part read on its own", () => {
  it("puts signers, holdings, transfers and flows together", async () => {
    const getTreasury = await freshGetTreasury();
    const treasury = await getTreasury();

    expect(treasury.errors).toStrictEqual([]);
    expect(treasury.readAt).toBe("2026-12-12T14:00:00.000Z");
    expect(treasury.ethPrice).toBe(2000.5);
    expect(treasury.totalUsd).toBe(7328);
    expect(
      treasury.safes.map((s) => [s.key, s.threshold, s.signers.length]),
    ).toStrictEqual([
      ["operations", 2, 4],
      ["treasury", 3, 5],
    ]);
    expect(treasury.safes[0].holdings).toContainEqual({
      token: "USDC",
      amount: "1947",
      usd: 1947,
    });
    expect(treasury.safes[1].totalUsd).toBe(5381);
    // the refill is in both Safes' lists: once here, as the Treasury's row
    expect(
      treasury.transfers.map((t) => [t.safe, t.direction, t.internal, t.usd]),
    ).toStrictEqual([
      ["operations", "out", false, 1500],
      ["treasury", "out", true, 2000],
    ]);
    expect(treasury.flows).toStrictEqual([
      { month: "2026-11", in: 0, out: 1500 },
    ]);
    expect(treasury.transfersSince).toBeNull();
    // what a loader returns must survive JSON
    expect(JSON.parse(JSON.stringify(treasury))).toStrictEqual(treasury);
  });

  it("asks the chain again after 5 minutes and the service after 30", async () => {
    const getTreasury = await freshGetTreasury();
    await getTreasury();
    await getTreasury();
    expect(multicall).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    vi.advanceTimersByTime(5 * 60_000 + 1);
    await getTreasury();
    expect(multicall).toHaveBeenCalledTimes(2);
    expect(getEthPrice).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    vi.advanceTimersByTime(25 * 60_000);
    await getTreasury();
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("shares one read between visitors who arrive together", async () => {
    const getTreasury = await freshGetTreasury();
    await Promise.all([getTreasury(), getTreasury(), getTreasury()]);
    expect(multicall).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("counts ETH at $0 and says so when the price cannot be read", async () => {
    getEthPrice.mockRejectedValue(new Error("rpc down"));
    const getTreasury = await freshGetTreasury();
    const treasury = await getTreasury();
    expect(treasury.ethPrice).toBeNull();
    expect(treasury.errors).toStrictEqual([
      "The ETH price could not be read, so ETH is counted at $0.",
    ]);
    expect(treasury.totalUsd).toBe(7328);
    expect(treasury.transfers).toHaveLength(2);
  });

  it("keeps the rest when the chain cannot be read", async () => {
    multicall.mockRejectedValue(new Error("rpc down"));
    const getTreasury = await freshGetTreasury();
    const treasury = await getTreasury();
    expect(treasury.errors).toStrictEqual([
      "The Safes’ signers and balances could not be read from Ethereum.",
    ]);
    expect(treasury.safes[0]).toMatchObject({
      name: "Operations",
      threshold: null,
      signers: [],
      holdings: [],
      totalUsd: 0,
    });
    expect(treasury.transfers).toHaveLength(2);
  });

  it("names the one call that failed and keeps the others", async () => {
    const results: unknown[] = [...CHAIN];
    results[0] = failed; // the Operations Safe's getOwners
    results[10] = failed; // the Treasury Safe's USDT balance
    multicall.mockResolvedValue(results);
    const getTreasury = await freshGetTreasury();
    const treasury = await getTreasury();
    expect(treasury.errors).toStrictEqual([
      "The Operations Safe’s signers could not be read.",
      "The Treasury Safe’s USDT balance could not be read.",
    ]);
    expect(treasury.safes[0].signers).toStrictEqual([]);
    expect(treasury.safes[1].holdings.map((h) => h.token)).toStrictEqual([
      "ETH",
      "USDC",
      "DAI",
    ]);
    expect(treasury.totalUsd).toBe(7328);
  });

  it("gives an empty list and a sentence when the service has never answered", async () => {
    fetchMock.mockImplementation((url) =>
      url.includes(TREASURY.address)
        ? Promise.resolve(new Response("Too many requests", { status: 429 }))
        : serveTransfers(url),
    );
    const getTreasury = await freshGetTreasury();
    const treasury = await getTreasury();
    expect(treasury.errors).toStrictEqual([
      "The Treasury Safe’s recent transfers could not be read.",
    ]);
    // the refill is still known, from the Operations Safe's side
    expect(
      treasury.transfers.map((t) => [t.safe, t.direction, t.internal]),
    ).toStrictEqual([
      ["operations", "out", false],
      ["operations", "in", true],
    ]);
    expect(treasury.totalUsd).toBe(7328);
  });

  it("serves the last good transfers when a refresh fails, and waits before retrying", async () => {
    const getTreasury = await freshGetTreasury();
    await getTreasury();

    vi.advanceTimersByTime(30 * 60_000 + 1);
    fetchMock.mockRejectedValue(new Error("network down"));
    const stale = await getTreasury();
    expect(stale.transfers).toHaveLength(2);
    expect(stale.errors).toStrictEqual([
      "The Operations Safe’s recent transfers could not be refreshed, so they may be out of date.",
      "The Treasury Safe’s recent transfers could not be refreshed, so they may be out of date.",
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(4);

    // a visit right after does not ask the failing service again
    await getTreasury();
    expect(fetchMock).toHaveBeenCalledTimes(4);

    vi.advanceTimersByTime(60_000 + 1);
    fetchMock.mockImplementation(serveTransfers);
    const fresh = await getTreasury();
    expect(fresh.errors).toStrictEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(6);
  });

  it("does not let an answer that is not a transfers page replace the last good one", async () => {
    const getTreasury = await freshGetTreasury();
    await getTreasury();
    vi.advanceTimersByTime(30 * 60_000 + 1);
    fetchMock.mockImplementation(() =>
      Promise.resolve(Response.json({ detail: "Not found" })),
    );
    const treasury = await getTreasury();
    expect(treasury.transfers).toHaveLength(2);
    expect(treasury.errors).toHaveLength(2);
  });

  it("says from when the transfers are whole when a Safe has older ones", async () => {
    fetchMock.mockImplementation((url) =>
      url.includes(OPERATIONS.address)
        ? Promise.resolve(
            Response.json({ next: "https://next", results: [PAYOUT, REFILL] }),
          )
        : serveTransfers(url),
    );
    const getTreasury = await freshGetTreasury();
    const treasury = await getTreasury();
    expect(treasury.transfersSince).toBe("2026-11-02T10:00:00.000Z");
  });
});
