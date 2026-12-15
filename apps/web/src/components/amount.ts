import { INTUITION } from "@intuition-box/core/intuition/network";
import { formatEther, parseEther } from "viem";

/** An amount of TRUST as the delegation screens show it: up to 4 decimals, with the symbol. */
export const fmtTrust = (wei: bigint) =>
  `${Number(formatEther(wei))
    .toFixed(4)
    .replace(/\.?0+$/, "")} ${INTUITION.currencySymbol}`;

/** The key's gas, at setup, at a top-up and at a recovery: 1 TRUST lasts a long time on this chain (ADRs 0070, 0072); the user may change it. */
export const DEFAULT_FLOAT = "1";

/** Parses a typed amount of TRUST: the wei, or the line saying what is wrong. */
export function parseAmount(value: string): { wei: bigint; problem: string } {
  if (!value.trim()) return { wei: 0n, problem: "Enter an amount." };
  try {
    const wei = parseEther(value.trim());
    return wei > 0n
      ? { wei, problem: "" }
      : { wei, problem: "Enter an amount above 0." };
  } catch {
    return {
      wei: 0n,
      problem: `Enter a number of ${INTUITION.currencySymbol}, such as 1 or 0.5.`,
    };
  }
}
