import { describe, expect, it } from "vitest";

import { SAFES, TOKENS, safeAppUrl, safeAt, tokenAt } from "./safes";

describe("the DAO's Safes and the tokens counted in them", () => {
  it("finds an allowlisted token by its contract address, whatever the case", () => {
    expect(tokenAt("0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48")?.symbol).toBe(
      "USDC",
    );
    expect(tokenAt(null)?.symbol).toBe("ETH");
  });

  it("knows no token outside the allowlist", () => {
    expect(
      tokenAt("0x000000000000000000000000000000000000dEaD"),
    ).toBeUndefined();
  });

  it("finds a Safe by its address, whatever the case", () => {
    expect(safeAt(SAFES[0].address.toLowerCase())?.key).toBe("operations");
    expect(safeAt(SAFES[1].address)?.key).toBe("treasury");
    expect(safeAt(TOKENS[1].address ?? "")).toBeUndefined();
  });

  it("links a Safe to the Safe app on Ethereum", () => {
    expect(safeAppUrl(SAFES[0].address)).toBe(
      "https://app.safe.global/home?safe=eth:0x39d84e41EAc6F94709d3715fe5E367F4e6B83f80",
    );
  });
});
