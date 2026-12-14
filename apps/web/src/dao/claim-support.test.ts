import { describe, expect, it } from "vitest";

import { byNetSupport, claimSupport } from "./claim-support";

const ETHER = 10n ** 18n;

/** A claim as the list query returns it, with what each side holds, in TRUST. */
const claim = (
  id: string,
  name: string,
  forTrust: number,
  againstTrust: number,
  backers = [1, 0],
) =>
  ({
    term_id: id,
    subject: {
      label: name,
      value: { thing: { description: `${name}, described` } },
    },
    term: {
      vaults: [
        {
          total_assets: (BigInt(forTrust) * ETHER).toString(),
          position_count: backers[0],
        },
      ],
    },
    counter_term: {
      vaults: [
        {
          total_assets: (BigInt(againstTrust) * ETHER).toString(),
          position_count: backers[1],
        },
      ],
    },
    // only the fields the helper reads
  }) as unknown as Parameters<typeof claimSupport>[0];

describe("claimSupport", () => {
  it("reads the item, its stakes in TRUST and its backers on both sides", () => {
    expect(claimSupport(claim("0x1", "Open by default", 3, 1, [4, 2]))).toEqual(
      {
        id: "0x1",
        name: "Open by default",
        description: "Open by default, described",
        for: 3,
        against: 1,
        backers: 6,
      },
    );
  });

  it("counts a claim with no vault yet as unbacked", () => {
    const bare = {
      term_id: "0x2",
      subject: { label: "New" },
      term: null,
      counter_term: null,
    } as unknown as Parameters<typeof claimSupport>[0];
    expect(claimSupport(bare)).toMatchObject({
      for: 0,
      against: 0,
      backers: 0,
    });
  });
});

describe("byNetSupport", () => {
  it("puts the most backed, net of what is against, first", () => {
    const sorted = [
      claimSupport(claim("0xa", "Contested", 10, 9)),
      claimSupport(claim("0xb", "Agreed", 5, 0)),
      claimSupport(claim("0xc", "Opposed", 1, 4)),
    ].sort(byNetSupport);
    expect(sorted.map((c) => c.name)).toEqual([
      "Agreed",
      "Contested",
      "Opposed",
    ]);
  });
});
