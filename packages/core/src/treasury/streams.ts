import type { Address, Hex } from "viem";

import type { SignedTransactions } from "./notes";
import type { SafeKey } from "./safes";
import type { Transfer } from "./transfers";

/**
 * Streams: payments a Safe makes little by little through a module its signers
 * installed, with no signature for each one. Nothing in a transfer says so; a
 * stream's payment is known by what it is not: money that left the Safe in a
 * transaction its signers did not sign.
 */

/**
 * `transfers` with `stream` set on each payment out of a Safe that none of its
 * signed transactions made. A Safe whose signed transactions are unknown has
 * no stream marked, and neither has a transfer older than the list of them
 * goes back: without the list, a signed payment would pass for a stream.
 */
export function withStreams<
  T extends Pick<
    Transfer,
    "safe" | "hash" | "date" | "direction" | "internal" | "exchange"
  >,
>(
  transfers: readonly T[],
  signed: Partial<Record<SafeKey, SignedTransactions>>,
): Array<T & { stream?: boolean }> {
  return transfers.map((transfer) => {
    const known = signed[transfer.safe];
    const isStream =
      !!known &&
      transfer.direction === "out" &&
      !transfer.internal &&
      !transfer.exchange &&
      !known.hashes.has(transfer.hash.toLowerCase()) &&
      (known.since === null || transfer.date >= known.since);
    return isStream ? { ...transfer, stream: true } : transfer;
  });
}

/** One payment of a stream. */
export interface StreamPayment {
  /** ISO 8601 in UTC. */
  date: string;
  hash: Hex;
  usd: number;
}

export interface StreamMonth {
  /** "2026-11". */
  month: string;
  usd: number;
  /** The month is not over: its total is so far. */
  current: boolean;
  /** The month's payments, newest first. */
  payments: StreamPayment[];
}

export interface Stream {
  safe: SafeKey;
  recipient: Address;
  /** The whole months shown and the current one, newest first; a month with no payment is $0. */
  months: StreamMonth[];
  /** The average of the whole months. `null` when there is none yet. */
  perMonthUsd: number | null;
  /** How many payments, over the months shown. */
  payments: number;
  /** The latest payment, ISO 8601 in UTC. */
  lastPaid: string;
}

const monthOf = (iso: string) => iso.slice(0, 7);

/** The months from `first` to `last`, both "2026-11", newest first. */
function monthsBetween(first: string, last: string): string[] {
  const months: string[] = [];
  let [year, month] = last.split("-").map(Number);
  while (`${year}-${String(month).padStart(2, "0")}` >= first) {
    months.push(`${year}-${String(month).padStart(2, "0")}`);
    month -= 1;
    if (month === 0) {
      month = 12;
      year -= 1;
    }
  }
  return months;
}

/**
 * Each stream, one per Safe and recipient, with what it paid each month.
 * - `since`: the transfers are whole only from this date on (`null`: all of
 *   them are), so its month and earlier ones are left out as partial.
 * - `now`: the current month is shown and marked, and kept out of the average.
 * The highest paid come first.
 */
export function toStreams(
  transfers: readonly Transfer[],
  { since, now }: { since: string | null; now: string },
): Stream[] {
  const firstWhole = since === null ? null : monthOf(since);
  const paid = transfers.filter(
    (transfer) =>
      transfer.stream &&
      (firstWhole === null || monthOf(transfer.date) > firstWhole),
  );
  const groups = new Map<string, Transfer[]>();
  for (const transfer of paid) {
    const key = `${transfer.safe}:${transfer.counterparty.toLowerCase()}`;
    groups.set(key, [...(groups.get(key) ?? []), transfer]);
  }
  const current = monthOf(now);
  return [...groups.values()]
    .map((payments): Stream => {
      const dates = payments.map((p) => p.date).sort();
      const months = monthsBetween(monthOf(dates[0]), current).map(
        (month): StreamMonth => {
          const paidIn = payments
            .filter((p) => monthOf(p.date) === month)
            .sort((a, b) => b.date.localeCompare(a.date));
          return {
            month,
            usd: paidIn.reduce((sum, p) => sum + p.usd, 0),
            current: month === current,
            payments: paidIn.map((p) => ({
              date: p.date,
              hash: p.hash,
              usd: p.usd,
            })),
          };
        },
      );
      const whole = months.filter((m) => !m.current);
      return {
        safe: payments[0].safe,
        recipient: payments[0].counterparty,
        months,
        perMonthUsd:
          whole.length > 0
            ? whole.reduce((sum, m) => sum + m.usd, 0) / whole.length
            : null,
        payments: payments.length,
        lastPaid: dates[dates.length - 1],
      };
    })
    .sort((a, b) => (b.perMonthUsd ?? 0) - (a.perMonthUsd ?? 0));
}
