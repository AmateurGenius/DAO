import { safeAppUrl } from "@intuition-box/core/treasury/safes";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@waveso/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@waveso/ui/table";

import { AddressLink } from "./address-link";
import { formatTokenAmount, formatUsd } from "./format";
import type { TreasurySafe } from "./types";

export interface SafeCardProps {
  safe: TreasurySafe;
}

const subheading = "text-sm font-medium text-contrast";

/** One of the DAO's Safes: what it is for, who signs, what it holds. */
export function SafeCard({ safe }: SafeCardProps) {
  const titleId = `safe-${safe.key}`;
  const held = safe.holdings.filter((holding) => holding.amount !== "0");

  return (
    <Card render={<section aria-labelledby={titleId} />}>
      <CardHeader>
        <CardTitle
          render={({ children, ...props }) => (
            <h2 {...props} id={titleId}>
              {children}
            </h2>
          )}
        >
          {safe.name}
        </CardTitle>
        <CardDescription>{safe.role}</CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-6">
        <p className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <AddressLink address={safe.address} />
          <a
            href={safeAppUrl(safe.address)}
            target="_blank"
            rel="noreferrer"
            className="rounded-sm text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-focus/50 focus-visible:outline-hidden"
          >
            Open in the Safe app
          </a>
        </p>

        <div>
          <h3 className={subheading}>
            {safe.threshold === null
              ? "Signers"
              : `${safe.threshold} of ${safe.signers.length} signers`}
          </h3>
          {safe.signers.length ? (
            <ul
              aria-label={`${safe.name} signers`}
              className="mt-2 flex flex-wrap gap-x-4 gap-y-1"
            >
              {safe.signers.map((signer) => (
                <li key={signer}>
                  <AddressLink address={signer} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-muted">The signers could not be read.</p>
          )}
        </div>

        <div>
          <h3 className={subheading}>Holdings</h3>
          {safe.holdings.length === 0 ? (
            <p className="mt-2 text-muted">The balances could not be read.</p>
          ) : held.length === 0 ? (
            <p className="mt-2 text-muted">
              This Safe holds nothing right now.
            </p>
          ) : (
            <Table aria-label={`${safe.name} holdings`} className="mt-1">
              <TableHeader>
                <TableRow>
                  <TableHead scope="col">Token</TableHead>
                  <TableHead scope="col" className="text-end">
                    Amount
                  </TableHead>
                  <TableHead scope="col" className="text-end">
                    Value
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {held.map((holding) => (
                  <TableRow key={holding.token}>
                    <TableHead scope="row">{holding.token}</TableHead>
                    <TableCell className="text-end font-mono tabular-nums">
                      {formatTokenAmount(holding.amount, holding.token)}
                    </TableCell>
                    <TableCell className="text-end font-mono tabular-nums">
                      {formatUsd(holding.usd)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TableHead scope="row" colSpan={2}>
                    Total
                  </TableHead>
                  <TableCell className="text-end font-mono tabular-nums">
                    {formatUsd(safe.totalUsd)}
                  </TableCell>
                </TableRow>
              </TableFooter>
            </Table>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
