import type { Address } from "viem";

/**
 * Where the DAO's funds are: two Safe accounts on Ethereum mainnet, and the
 * only tokens counted in them. Signers and thresholds are not written here:
 * they change on-chain, so they are read from the chain every time.
 */

/** Ethereum mainnet, where both Safes live. */
export const TREASURY_CHAIN_ID = 1;

export const EXPLORER = "https://etherscan.io";

export type SafeKey = "operations" | "treasury";

export interface Safe {
  key: SafeKey;
  name: string;
  address: Address;
  /** One sentence on what the Safe is for. */
  role: string;
}

export const SAFES: readonly Safe[] = [
  {
    key: "operations",
    name: "Operations",
    address: "0x39d84e41EAc6F94709d3715fe5E367F4e6B83f80",
    role: "Pays contributors, missions and rewards.",
  },
  {
    key: "treasury",
    name: "Treasury",
    address: "0x8A22B3a864A382Bf6296c92766ed890A7C877C46",
    role: "Receives the monthly funding and refills Operations.",
  },
];

export type TokenSymbol = "ETH" | "USDC" | "USDT" | "DAI";

export interface Token {
  symbol: TokenSymbol;
  /** `null` for ETH, which has no contract. */
  address: Address | null;
  decimals: number;
  /** A stablecoin is counted at $1, ETH at its price feed. */
  isStable: boolean;
}

/**
 * The only tokens shown. Anyone can send any token to a Safe, and attackers
 * do (spam airdrops, fakes named "USDT"), so a token counts by its contract
 * address here and never by the symbol it claims.
 */
export const TOKENS: readonly Token[] = [
  { symbol: "ETH", address: null, decimals: 18, isStable: false },
  {
    symbol: "USDC",
    address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
    decimals: 6,
    isStable: true,
  },
  {
    symbol: "USDT",
    address: "0xdAC17F958D2ee523a2206206994597C13D831ec7",
    decimals: 6,
    isStable: true,
  },
  {
    symbol: "DAI",
    address: "0x6B175474E89094C44Da98b954EedeAC495271d0F",
    decimals: 18,
    isStable: true,
  },
];

const sameAddress = (a: string, b: string) =>
  a.toLowerCase() === b.toLowerCase();

/** The allowlisted token at `address` (`null` is ETH), if there is one. */
export const tokenAt = (address: string | null): Token | undefined =>
  TOKENS.find((t) =>
    t.address === null || address === null
      ? t.address === address
      : sameAddress(t.address, address),
  );

/** The DAO Safe at `address`, if it is one of the two. */
export const safeAt = (address: string): Safe | undefined =>
  SAFES.find((s) => sameAddress(s.address, address));

export const safeAppUrl = (address: Address) =>
  `https://app.safe.global/home?safe=eth:${address}`;

export const explorerAddressUrl = (address: Address) =>
  `${EXPLORER}/address/${address}`;

/** Safe's own explanation of a threshold: how many signers a transaction needs. */
export const SAFE_THRESHOLD_DOCS =
  "https://docs.safe.global/home/glossary#threshold";

export const explorerTxUrl = (hash: string) => `${EXPLORER}/tx/${hash}`;

/** The Safe Transaction Service's executed transactions of one Safe, newest first: where the signers' notes are. */
export const safeTransactionsUrl = (address: Address) =>
  `https://api.safe.global/tx-service/eth/api/v1/safes/${address}/multisig-transactions/?limit=100&executed=true`;

/** The Safe Transaction Service's transfers of one Safe, newest first. No key needed. */
export const safeTransfersUrl = (address: Address) =>
  `https://api.safe.global/tx-service/eth/api/v1/safes/${address}/transfers/?limit=100`;
