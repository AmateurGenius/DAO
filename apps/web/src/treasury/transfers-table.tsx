import { payeeNameAt } from "@intuition-box/core/treasury/funding";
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

import { AddressLink } from "./address-link";
import { formatTokenAmount, formatUtcDay } from "./format";

export interface TransfersTableProps {
  /** One Safe's transfers as it sees them, newest first. */
  transfers: readonly Transfer[];
  /** Names the table: "Treasury transfers". */
  label: string;
  /** Say which Safe each row is of: for a list that mixes the two. */
  withSafe?: boolean;
  /** What the other side's column is called: "Receiver" for a list of payments. */
  party?: string;
}

const safeName = (key: Transfer["safe"]) =>
  SAFES.find((safe) => safe.key === key)?.name ?? key;

const KIND: Record<
  "in" | "out" | "internal" | "exchange" | "stream",
  { label: string; variant: BadgeProps["variant"] }
> = {
  in: { label: "In", variant: "success" },
  out: { label: "Out", variant: "secondary" },
  internal: { label: "Internal", variant: "outline" },
  exchange: { label: "Swap", variant: "outline" },
  stream: { label: "Stream", variant: "secondary" },
};

/** One Safe's transfers, one row each: the date opens the transaction. Wider than its column, it scrolls sideways on its own. */
export function TransfersTable({
  transfers,
  label,
  withSafe = false,
  party = "From / to",
}: TransfersTableProps) {
  return (
    <Table aria-label={label}>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">Date (UTC)</TableHead>
          {withSafe && <TableHead scope="col">Safe</TableHead>}
          <TableHead scope="col">
            <span className="sr-only">Direction</span>
          </TableHead>
          <TableHead scope="col" className="text-end">
            Amount
          </TableHead>
          <TableHead scope="col">{party}</TableHead>
          <TableHead scope="col">Note</TableHead>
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
                  : transfer.stream
                    ? "stream"
                    : transfer.direction
            ];
          return (
            <TableRow key={`${transfer.safe}-${transfer.id}`}>
              <TableCell className="font-mono tabular-nums">
                <a
                  href={explorerTxUrl(transfer.hash)}
                  target="_blank"
                  rel="noreferrer"
                  title={`Transaction ${transfer.hash}`}
                  className="rounded-sm text-muted underline-offset-4 hover:text-contrast hover:underline focus-visible:ring-2 focus-visible:ring-focus/50 focus-visible:outline-hidden"
                >
                  <time dateTime={transfer.date}>
                    {formatUtcDay(transfer.date)}
                  </time>
                </a>
              </TableCell>
              {withSafe && <TableCell>{safeName(transfer.safe)}</TableCell>}
              <TableCell>
                <Badge variant={kind.variant}>{kind.label}</Badge>
              </TableCell>
              <TableCell className="text-end font-mono tabular-nums">
                {transfer.direction === "in" ? "+" : "−"}
                {formatTokenAmount(transfer.amount, transfer.token)}{" "}
                {transfer.token}
              </TableCell>
              <TableCell>
                <AddressLink
                  address={transfer.counterparty}
                  // the addresses with a name: the other Safe, and whom the DAO pays regularly
                  label={
                    safeAt(transfer.counterparty)?.name ??
                    payeeNameAt(transfer.counterparty)
                  }
                />
              </TableCell>
              <TableCell className="min-w-40 whitespace-normal text-contrast">
                {transfer.note ?? (
                  <span className="text-subtle" aria-label="No note">
                    —
                  </span>
                )}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
