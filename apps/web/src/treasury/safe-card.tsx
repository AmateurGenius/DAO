import {
  SAFE_THRESHOLD_DOCS,
  safeAppUrl,
} from "@intuition-box/core/treasury/safes";
import type { Transfer } from "@intuition-box/core/treasury/transfers";
import { Badge } from "@waveso/ui/badge";

import { AddressLink } from "./address-link";
import { formatTokenAmount, formatUsd, formatUtcDay } from "./format";
import { SafeLogo } from "./safe-logo";
import { TransfersTable } from "./transfers-table";
import type { TreasurySafe } from "./types";

export interface SafeCardProps {
  safe: TreasurySafe;
  /** What came into this Safe or moved inside the DAO, as the Safe sees it, newest first: its payments out are listed elsewhere. */
  transfers: readonly Transfer[];
  /** The transfers are read only from this date on. `null`: all of them are. */
  since: string | null;
}

/** How many transfers a card lists. */
const SHOWN_TRANSFERS = 25;

const label = "text-xs font-medium tracking-widest text-subtle uppercase";

const link =
  "rounded-sm text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-focus/50 focus-visible:outline-hidden";

/**
 * One of the DAO's Safes, in three bands:
 * - what it is and what it holds in all;
 * - its address, its signing rule and the way to the Safe app;
 * - what it holds, token by token, beside its own recent transfers, which
 *   scroll in the card so that it stays short.
 */
export function SafeCard({ safe, transfers, since }: SafeCardProps) {
  const titleId = `safe-${safe.key}`;
  const held = safe.holdings.filter((holding) => holding.amount !== "0");
  const shown = transfers.slice(0, SHOWN_TRANSFERS);
  // a dollar stablecoin's amount is its value: the value is only worth a
  // second figure for a token whose price moves
  const priced = (token: string) => token === "ETH";

  return (
    <section
      aria-labelledby={titleId}
      className="overflow-hidden rounded-lg border border-edge bg-surface"
    >
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 pt-5">
        <SafeLogo className="h-10 w-10" />
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="text-lg font-semibold text-contrast">
            {safe.name}
          </h2>
          <p className="text-sm text-muted">{safe.role}</p>
        </div>
        <p className="text-end">
          <span className={`block ${label}`}>Holds</span>
          <span className="font-mono text-2xl font-semibold text-contrast tabular-nums">
            {formatUsd(safe.totalUsd)}
          </span>
        </p>
      </div>

      {/* the account, its signing rule with Safe's own page on it, and the Safe app */}
      <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-y border-line px-5 py-3 text-sm">
        <AddressLink address={safe.address} />
        {safe.threshold === null ? (
          <span className="text-muted">The signers could not be read.</span>
        ) : (
          <span className="flex items-center gap-2">
            <Badge variant="secondary">
              {safe.threshold} of {safe.signers.length} signers
            </Badge>
            <a
              href={SAFE_THRESHOLD_DOCS}
              target="_blank"
              rel="noreferrer"
              className={link}
            >
              What this means
            </a>
          </span>
        )}
        <a
          href={safeAppUrl(safe.address)}
          target="_blank"
          rel="noreferrer"
          className={`${link} @2xl:ml-auto`}
        >
          Open in the Safe app
        </a>
      </p>

      <div className="grid gap-x-8 gap-y-6 p-5 @4xl:grid-cols-[minmax(0,13rem)_minmax(0,1fr)]">
        <div>
          <h3 className={label}>Holdings</h3>
          {safe.holdings.length === 0 ? (
            <p className="mt-2 text-sm text-muted">
              The balances could not be read.
            </p>
          ) : held.length === 0 ? (
            <p className="mt-2 text-sm text-muted">
              This Safe holds nothing right now.
            </p>
          ) : (
            <dl
              aria-label={`${safe.name} holdings`}
              className="mt-2 divide-y divide-line"
            >
              {held.map((holding) => (
                <div
                  key={holding.token}
                  className="flex items-baseline justify-between gap-4 py-2"
                >
                  <dt className="text-sm text-muted">{holding.token}</dt>
                  <dd className="text-end font-mono text-contrast tabular-nums">
                    {formatTokenAmount(holding.amount, holding.token)}
                    {priced(holding.token) && (
                      <span className="block text-xs text-subtle">
                        {formatUsd(holding.usd)}
                      </span>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>

        <div className="min-w-0">
          <h3 className={label}>Money in and moved</h3>
          {shown.length === 0 ? (
            <p className="mt-2 text-sm text-muted">No transfers to show.</p>
          ) : (
            <div
              className="mt-1 max-h-56 overflow-y-auto"
              // reachable by keyboard, to scroll it
              // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
              tabIndex={0}
              role="group"
              aria-label={`${safe.name} recent transfers, scrollable`}
            >
              <TransfersTable
                transfers={shown}
                label={`${safe.name} transfers`}
              />
            </div>
          )}
          {(transfers.length > shown.length || since) && (
            <p className="mt-2 text-xs text-subtle">
              {transfers.length > shown.length &&
                `Showing the ${shown.length} most recent of ${transfers.length} transfers. `}
              {since &&
                `Transfers before ${formatUtcDay(since)} are not read here.`}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
