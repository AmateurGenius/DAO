import type { Address, Hex } from "viem";
import { describe, expect, it } from "vitest";

import type { SignedTransactions } from "./notes";
import { toStreams, withStreams } from "./streams";
import type { Transfer } from "./transfers";

const ALICE: Address = "0x00000000000000000000000000000000000000a1";
const BOB: Address = "0x00000000000000000000000000000000000000b2";
const hash = (n: number): Hex => `0x${String(n).padStart(64, "0")}`;

let next = 0;
const transfer = (over: Partial<Transfer>): Transfer => ({
  id: `t${(next += 1)}`,
  safe: "operations",
  date: "2026-10-05T10:00:00Z",
  hash: hash(next),
  direction: "out",
  internal: false,
  exchange: false,
  counterparty: ALICE,
  token: "USDC",
  amount: "100",
  usd: 100,
  ...over,
});

const signed = (
  hashes: string[],
  since: string | null = null,
): SignedTransactions => ({
  hashes: new Set(hashes),
  notes: new Map(),
  since,
});

describe("withStreams", () => {
  it("marks a payment out that no signed transaction made", () => {
    const paid = transfer({ hash: hash(900) });
    const streamed = transfer({ hash: hash(901) });
    const [a, b] = withStreams([paid, streamed], {
      operations: signed([hash(900)]),
    });
    expect(a.stream).toBeUndefined();
    expect(b.stream).toBe(true);
  });

  it("marks nothing that came in, moved between the Safes or was a swap", () => {
    const marked = withStreams(
      [
        transfer({ direction: "in" }),
        transfer({ internal: true }),
        transfer({ exchange: true }),
      ],
      { operations: signed([]) },
    );
    expect(marked.some((t) => t.stream)).toBe(false);
  });

  it("marks nothing for a Safe whose signed transactions are unknown, or older than their list", () => {
    const old = transfer({ date: "2026-01-05T10:00:00Z" });
    expect(withStreams([old], {})[0].stream).toBeUndefined();
    expect(
      withStreams([old], {
        operations: signed([], "2026-06-01T00:00:00Z"),
      })[0].stream,
    ).toBeUndefined();
  });
});

describe("toStreams", () => {
  const paid = (date: string, usd: number, counterparty = ALICE) =>
    transfer({ date, usd, counterparty, stream: true });

  it("gives each recipient its months, newest first, and the average of the whole ones", () => {
    const [bob, alice] = toStreams(
      [
        paid("2026-10-05T10:00:00Z", 1000),
        paid("2026-10-20T10:00:00Z", 500),
        paid("2026-11-03T10:00:00Z", 2500),
        paid("2026-12-02T10:00:00Z", 300),
        paid("2026-11-09T10:00:00Z", 9000, BOB),
        // not a stream: a signed payment
        transfer({ date: "2026-11-10T10:00:00Z", usd: 4000 }),
      ],
      { since: null, now: "2026-12-14T00:00:00Z" },
    );
    expect(bob.recipient).toBe(BOB);
    expect(alice.months.map((m) => [m.month, m.usd, m.current])).toEqual([
      ["2026-12", 300, true],
      ["2026-11", 2500, false],
      ["2026-10", 1500, false],
    ]);
    // each month keeps its payments, newest first
    expect(alice.months[2].payments.map((p) => [p.date, p.usd])).toEqual([
      ["2026-10-20T10:00:00Z", 500],
      ["2026-10-05T10:00:00Z", 1000],
    ]);
    expect(alice.perMonthUsd).toBe(2000);
    expect(alice.payments).toBe(4);
    expect(alice.lastPaid).toBe("2026-12-02T10:00:00Z");
  });

  it("counts a month with no payment as $0, across a new year", () => {
    const [stream] = toStreams(
      [paid("2026-11-09T10:00:00Z", 600), paid("2027-01-04T10:00:00Z", 50)],
      { since: null, now: "2027-01-20T00:00:00Z" },
    );
    expect(stream.months.map((m) => [m.month, m.usd])).toEqual([
      ["2027-01", 50],
      ["2026-12", 0],
      ["2026-11", 600],
    ]);
    expect(stream.perMonthUsd).toBe(300);
  });

  it("leaves out the month the transfers are cut in, and earlier ones", () => {
    const [stream] = toStreams(
      [paid("2026-08-20T10:00:00Z", 700), paid("2026-09-05T10:00:00Z", 900)],
      { since: "2026-08-10T00:00:00Z", now: "2026-10-14T00:00:00Z" },
    );
    expect(stream.months.map((m) => m.month)).toEqual(["2026-10", "2026-09"]);
    expect(stream.perMonthUsd).toBe(900);
  });

  it("has no average before a first whole month", () => {
    const [stream] = toStreams([paid("2026-12-02T10:00:00Z", 300)], {
      since: null,
      now: "2026-12-14T00:00:00Z",
    });
    expect(stream.perMonthUsd).toBeNull();
  });
});
