import { formatUnits } from "viem";

import { TOKENS, type Token, type TokenSymbol } from "./safes";

export interface Holding {
  token: TokenSymbol;
  /** Exact, in token units ("5381.25"), never rounded. */
  amount: string;
  usd: number;
}

/**
 * A raw amount's value in USD: $1 per stablecoin, the price feed for ETH.
 * With no ETH price, ETH counts for $0 and the caller says so.
 */
export function usdValue(
  token: Token,
  raw: bigint,
  ethPrice: number | null,
): number {
  // the float is only the USD estimate: the exact amount stays a string
  const units = Number(formatUnits(raw, token.decimals));
  return token.isStable ? units : units * (ethPrice ?? 0);
}

/**
 * A Safe's holdings from its raw balances, in the allowlist's order. A token
 * whose balance could not be read is left out, not shown as zero.
 */
export function toHoldings(
  balances: Partial<Record<TokenSymbol, bigint>>,
  ethPrice: number | null,
): Holding[] {
  return TOKENS.flatMap((token) => {
    const raw = balances[token.symbol];
    if (raw === undefined) return [];
    return [
      {
        token: token.symbol,
        amount: formatUnits(raw, token.decimals),
        usd: usdValue(token, raw, ethPrice),
      },
    ];
  });
}

export const sumUsd = (rows: readonly { usd: number }[]) =>
  rows.reduce((sum, row) => sum + row.usd, 0);
