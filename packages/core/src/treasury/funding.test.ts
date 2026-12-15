import { describe, expect, it } from "vitest";

import {
  FUNDER,
  REFILL,
  SERVICES,
  STREAM_PAYEES,
  payeeNameAt,
  servicePerMonthUsd,
  streamPayeeAt,
} from "./funding";

describe("the DAO's funding, as stated", () => {
  it("passes on what it receives, and streams less than that", () => {
    expect(REFILL.perMonthUsd).toBe(FUNDER.perMonthUsd);
    const streamed = STREAM_PAYEES.reduce((sum, p) => sum + p.perMonthUsd, 0);
    expect(streamed).toBe(6300);
    expect(streamed).toBeLessThanOrEqual(REFILL.perMonthUsd);
  });

  it("spreads a yearly service over the year, for each one paid", () => {
    const domains = SERVICES.find((service) => service.every === "year");
    // three domains at $50 a year
    expect(domains && servicePerMonthUsd(domains)).toBe(12.5);
    const perMonth = SERVICES.reduce(
      (sum, s) => sum + servicePerMonthUsd(s),
      0,
    );
    expect(perMonth).toBeCloseTo(214, 2);
  });

  it("names whom a stream or a recurring mission pays", () => {
    expect(payeeNameAt("0xe2704c088cee404428c532527a613e4d4504c7c0")).toBe(
      "Wolfgang",
    );
    expect(payeeNameAt(STREAM_PAYEES[0].address)).toBe("Saulo");
    expect(payeeNameAt("0x0000000000000000000000000000000000000001")).toBe(
      undefined,
    );
  });

  it("finds a payee by address, whatever the case", () => {
    const [first] = STREAM_PAYEES;
    expect(streamPayeeAt(first.address.toLowerCase())?.name).toBe(first.name);
    expect(
      streamPayeeAt("0x0000000000000000000000000000000000000001"),
    ).toBeUndefined();
  });
});
