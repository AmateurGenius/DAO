import { describe, expect, it } from "vitest";

import { sumUsd, toHoldings } from "./holdings";

describe("a Safe's holdings", () => {
  it("counts a stablecoin at $1 and ETH at its price, amounts kept exact", () => {
    const holdings = toHoldings(
      { ETH: 1_500_000_000_000_000_000n, USDC: 5_381_250_001n, USDT: 0n },
      2000,
    );
    expect(holdings).toStrictEqual([
      { token: "ETH", amount: "1.5", usd: 3000 },
      { token: "USDC", amount: "5381.250001", usd: 5381.250001 },
      { token: "USDT", amount: "0", usd: 0 },
    ]);
    expect(sumUsd(holdings)).toBeCloseTo(8381.250001, 6);
  });

  it("leaves out a token whose balance could not be read", () => {
    expect(toHoldings({ DAI: 2n * 10n ** 18n }, 2000)).toStrictEqual([
      { token: "DAI", amount: "2", usd: 2 },
    ]);
  });

  it("counts ETH for $0 when its price is unknown", () => {
    expect(toHoldings({ ETH: 10n ** 18n }, null)).toStrictEqual([
      { token: "ETH", amount: "1", usd: 0 },
    ]);
  });
});
