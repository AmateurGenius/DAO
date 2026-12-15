import { z } from "zod";

/**
 * The notes signers write on a Safe's transactions in the Safe app ("Mission
 * 12: Delegation skill"). The Safe Transaction Service keeps each one in the
 * transaction's `origin`, a JSON string, beside the app that proposed it. They
 * are not on-chain: they say what the signers say a payment was for.
 */

/** Longer than any note seen; a longer one is cut, so a row stays a row. */
export const NOTE_MAX = 200;

/** One page of `GET /v1/safes/<address>/multisig-transactions/`. Rows are checked one by one. */
const transactionsPageSchema = z.object({
  next: z.string().nullish(),
  results: z.array(z.unknown()),
});

const transactionSchema = z.object({
  transactionHash: z.string().regex(/^0x[0-9a-fA-F]{64}$/),
  executionDate: z.string().nullish(),
  origin: z.string().nullish(),
});

/** What the signers' own transactions of one Safe tell about its transfers. */
export interface SignedTransactions {
  /** Every transaction the signers executed, by hash in lower case. */
  hashes: Set<string>;
  /** The notes they wrote, by the same hash. */
  notes: Map<string, string>;
  /**
   * The list is whole only from this date on, when the service cut it.
   * `null` when it goes back to the Safe's first transaction.
   */
  since: string | null;
}

const originSchema = z.object({ note: z.string() });

// the service escapes a few characters as HTML: "July &amp; August"
const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#x27;": "'",
  "&#39;": "'",
};

const clean = (note: string) => {
  const text = note
    .replace(/&(?:amp|lt|gt|quot|#x27|#39);/g, (entity) => ENTITIES[entity])
    .replace(/\s+/g, " ")
    .trim();
  return text.length > NOTE_MAX ? `${text.slice(0, NOTE_MAX - 1)}…` : text;
};

/**
 * A Safe's executed transactions, from the service's raw answer: their hashes
 * and their notes. A transaction with no note, or whose `origin` is not what
 * the Safe app writes, has a hash and no note. Throws a `ZodError` when the
 * answer is not a transactions page at all.
 */
export function toSignedTransactions(raw: unknown): SignedTransactions {
  const page = transactionsPageSchema.parse(raw);
  const hashes = new Set<string>();
  const notes = new Map<string, string>();
  let oldest: string | null = null;
  for (const row of page.results) {
    const transaction = transactionSchema.safeParse(row);
    if (!transaction.success) continue;
    const hash = transaction.data.transactionHash.toLowerCase();
    hashes.add(hash);
    const date = transaction.data.executionDate;
    if (date && (oldest === null || date < oldest)) oldest = date;
    let origin: unknown;
    try {
      origin = JSON.parse(transaction.data.origin ?? "");
    } catch {
      continue;
    }
    const parsed = originSchema.safeParse(origin);
    if (!parsed.success) continue;
    const note = clean(parsed.data.note);
    if (note) notes.set(hash, note);
  }
  return { hashes, notes, since: page.next ? oldest : null };
}

/** The notes alone (see `toSignedTransactions`). */
export const toNotes = (raw: unknown) => toSignedTransactions(raw).notes;

/** `transfers` with the note of each one's transaction, when it has one. */
export function withNotes<T extends { hash: string }>(
  transfers: readonly T[],
  notes: ReadonlyMap<string, string>,
): Array<T & { note?: string }> {
  return transfers.map((transfer) => {
    const note = notes.get(transfer.hash.toLowerCase());
    return note ? { ...transfer, note } : transfer;
  });
}
