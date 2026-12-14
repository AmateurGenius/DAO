import { Alert, AlertDescription, AlertTitle } from "@waveso/ui/alert";

import { pageMeta } from "@/lib/page-meta";
import { formatUsd, formatUtcDay, formatUtcMinute } from "@/treasury/format";
import { SafeCard } from "@/treasury/safe-card";
import { TransfersTable } from "@/treasury/transfers-table";
import { getTreasury } from "@/treasury/treasury.server";

import type { Route } from "./+types/treasury";

export async function loader() {
  return getTreasury();
}

export const meta: Route.MetaFunction = ({ matches }) =>
  pageMeta(
    "Treasury",
    "The intuition.box DAO’s funds: two Safe accounts on Ethereum, their signers, holdings and recent transfers.",
    matches,
  );

/** Past this many, the page says how many transfers it leaves out. */
const SHOWN_TRANSFERS = 25;

/**
 * The DAO's funds, read from Ethereum: what each Safe holds, who signs for
 * it, and the latest money in and out.
 */
export default function TreasuryPage({ loaderData }: Route.ComponentProps) {
  const treasury = loaderData;
  const shown = treasury.transfers.slice(0, SHOWN_TRANSFERS);
  const stats = [
    { label: "Total held", usd: treasury.totalUsd },
    ...treasury.safes.map((safe) => ({ label: safe.name, usd: safe.totalUsd })),
  ];

  return (
    <div className="w-full py-6">
      <h1 className="text-3xl font-semibold tracking-tight text-contrast">
        Treasury
      </h1>
      <p className="mt-2 max-w-prose text-base leading-relaxed text-muted">
        The DAO’s funds sit in two Safe accounts on Ethereum, and a transfer out
        of either needs several signers. This page reads both from the chain.
      </p>
      <p className="mt-2 text-sm text-subtle">
        Read on{" "}
        <time dateTime={treasury.readAt}>
          {formatUtcMinute(treasury.readAt)}
        </time>
      </p>

      {treasury.errors.length > 0 && (
        <Alert variant="warning" className="mt-6">
          <AlertTitle>Some of this page could not be read</AlertTitle>
          <AlertDescription>
            <ul className="flex list-disc flex-col gap-1 ps-4">
              {treasury.errors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}

      <dl className="mt-6 grid gap-3 @2xl:grid-cols-3">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className="rounded-lg border border-edge bg-surface p-4"
          >
            <dt className="text-sm text-muted">{stat.label}</dt>
            <dd className="mt-1 font-mono text-2xl font-semibold text-contrast tabular-nums">
              {formatUsd(stat.usd)}
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-6 grid items-start gap-4 @4xl:grid-cols-2">
        {treasury.safes.map((safe) => (
          <SafeCard key={safe.key} safe={safe} />
        ))}
      </div>

      <section className="mt-12" aria-labelledby="recent-transfers">
        <h2
          id="recent-transfers"
          className="text-xl font-semibold text-contrast"
        >
          Recent transfers
        </h2>
        <p className="mt-1 max-w-prose text-base leading-relaxed text-muted">
          Transfers between the two Safes are marked internal, and a Safe
          trading one token for another is marked swap: neither is money in or
          out. Spam tokens and transfers worth less than $1 are left out.
        </p>
        <div className="mt-4">
          {shown.length === 0 ? (
            <p className="rounded-lg border border-dashed border-edge px-5 py-8 text-center text-muted">
              No transfers to show.
            </p>
          ) : (
            <TransfersTable transfers={shown} />
          )}
        </div>
        {treasury.transfers.length > shown.length && (
          <p className="mt-3 text-sm text-muted">
            Showing the {shown.length} most recent of{" "}
            {treasury.transfers.length} transfers.
          </p>
        )}
        {treasury.transfersSince && (
          <p className="mt-3 text-sm text-muted">
            Transfers before {formatUtcDay(treasury.transfersSince)} are not
            read here.
          </p>
        )}
      </section>
    </div>
  );
}
