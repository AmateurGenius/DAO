import { describe, expect, it } from "vitest";

import { NOTE_MAX, toNotes, withNotes } from "./notes";

const HASH = `0x${"ab".repeat(32)}`;
const OTHER = `0x${"cd".repeat(32)}`;

const row = (transactionHash: string | null, origin: unknown) => ({
  transactionHash,
  origin: typeof origin === "string" ? origin : JSON.stringify(origin),
});

describe("toNotes", () => {
  it("reads the note the Safe app keeps in a transaction's origin, by lower-case hash", () => {
    const notes = toNotes({
      results: [
        row(HASH.toUpperCase().replace("0X", "0x"), {
          url: "https://app.safe.global",
          note: "Mission 12: Delegation skill",
        }),
      ],
    });
    expect(notes.get(HASH)).toBe("Mission 12: Delegation skill");
  });

  it("leaves out a transaction with no note, an empty one, or an origin that is not JSON", () => {
    const notes = toNotes({
      results: [
        row(HASH, { url: "https://swap.cow.fi", name: "CoW Swap" }),
        row(OTHER, { note: "   " }),
        row(`0x${"ef".repeat(32)}`, "not json"),
        // not executed yet: no transaction hash
        row(null, { note: "Pending payment" }),
        "not a row",
      ],
    });
    expect(notes.size).toBe(0);
  });

  it("undoes the service's HTML escaping and tidies the spaces", () => {
    const notes = toNotes({
      results: [row(HASH, { note: " 6 * 1h Videos -  July &amp; August " })],
    });
    expect(notes.get(HASH)).toBe("6 * 1h Videos - July & August");
  });

  it("cuts a note longer than a row can hold", () => {
    const notes = toNotes({ results: [row(HASH, { note: "x".repeat(500) })] });
    expect(notes.get(HASH)).toHaveLength(NOTE_MAX);
    expect(notes.get(HASH)?.endsWith("…")).toBe(true);
  });

  it("throws when the answer is not a page of transactions", () => {
    expect(() => toNotes({ detail: "Too many requests" })).toThrow(/results/);
  });
});

describe("withNotes", () => {
  it("puts a transaction's note on each of its transfers, and leaves the others as they are", () => {
    const transfers = [
      { id: "a", hash: HASH.toUpperCase().replace("0X", "0x") },
      { id: "b", hash: HASH },
      { id: "c", hash: OTHER },
    ];
    expect(withNotes(transfers, new Map([[HASH, "Core contributor"]]))).toEqual(
      [
        { ...transfers[0], note: "Core contributor" },
        { ...transfers[1], note: "Core contributor" },
        transfers[2],
      ],
    );
  });
});
