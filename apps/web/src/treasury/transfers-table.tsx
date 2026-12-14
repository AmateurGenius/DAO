import {
  SAFES,
  explorerTxUrl,
  safeAt,
} from "@intuition-box/core/treasury/safes";
import type { Transfer } from "@intuition-box/core/treasury/transfers";
import { Badge, type BadgeProps } from "@waveso/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@waveso/ui/table";

import { shortAddress } from "@/components/account";

import { AddressLink } from "./address-link";
import { formatTokenAmount, formatUtcDay } from "./format";

export interface TransfersTableProps {
  /** Newest first. */
  transfers: readonly Transfer[];
}

const KIND: Record<
  "in" | "out" | "internal" | "exchange",
  { label: string; variant: BadgeProps["variant"] }
> = {
  in: { label: "In", variant: "success" },
  out: { label: "Out", variant: "secondary" },
  internal: { label: "Internal", variant: "outline" },
  exchange: { label: "Swap", variant: "outline" },
};

const safeName = (key: Transfer["safe"]) =>
  SAFES.find((safe) => safe.key === key)?.name ?? key;

/** The Safes' transfers, one row each. Wider than its column, it scrolls sideways on its own. */
export function TransfersTable({ transfers }: TransfersTableProps) {
  return (
    <Table aria-label="Recent transfers">
      <TableHeader>
        <TableRow>
          <TableHead scope="col">Date (UTC)</TableHead>
          <TableHead scope="col">Safe</TableHead>
          <TableHead scope="col">Direction</TableHead>
          <TableHead scope="col" className="text-end">
            Amount
          </TableHead>
          <TableHead scope="col">Counterparty</TableHead>
          <TableHead scope="col">Transaction</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {transfers.map((transfer) => {
          const kind =
            KIND[
              transfer.internal
                ? "internal"
                : transfer.exchange
                  ? "exchange"
                  : transfer.direction
            ];
          return (
            <TableRow key={`${transfer.safe}-${transfer.id}`}>
              <TableCell className="font-mono text-muted tabular-nums">
                <time dateTime={transfer.date}>
                  {formatUtcDay(transfer.date)}
                </time>
              </TableCell>
              <TableCell>{safeName(transfer.safe)}</TableCell>
              <TableCell>
                <Badge variant={kind.variant}>{kind.label}</Badge>
              </TableCell>
              <TableCell className="text-end font-mono tabular-nums">
                {/* an internal row is the sender's, so its amount leaves too */}
                {transfer.direction === "in" ? "+" : "−"}
                {formatTokenAmount(transfer.amount, transfer.token)}{" "}
                {transfer.token}
              </TableCell>
              <TableCell>
                <AddressLink
                  address={transfer.counterparty}
                  // the other Safe is the one address with a name: its role
                  label={safeAt(transfer.counterparty)?.name}
                />
              </TableCell>
              <TableCell>
                <a
                  href={explorerTxUrl(transfer.hash)}
                  target="_blank"
                  rel="noreferrer"
                  title={transfer.hash}
                  className="rounded-sm font-mono text-muted underline-offset-4 hover:text-contrast hover:underline focus-visible:ring-2 focus-visible:ring-focus/50 focus-visible:outline-hidden"
                >
                  {shortAddress(transfer.hash)}
                </a>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
