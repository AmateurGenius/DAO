import type { Address } from "viem";

import { MONTHLY_BUDGET_USD } from "../dao/budget";
import { DEFAULT_REWARD } from "../quests/constants";

/**
 * How the DAO's money moves, as its contributors state it: who funds it, how
 * the two Safes pass it on, and whom the Operations Safe streams it to. The
 * page shows this beside what the chain shows, so the two can be compared.
 * These are agreements between people, not on-chain facts: they change here.
 */

export const FUNDER = {
  name: "Intuition Foundation",
  perMonthUsd: MONTHLY_BUDGET_USD,
  /** What commits the funder to it. */
  basis: "Signed contract",
} as const;

/** The Treasury Safe passes the month's funding on to the Operations Safe. */
export const REFILL = {
  perMonthUsd: MONTHLY_BUDGET_USD,
  basis: "Delegation stream",
} as const;

/** What the Operations Safe sets aside for quests: one quest's reward a week. Paid when a quest closes, not streamed. */
export const QUEST_BUDGET = {
  name: "Quests",
  role: "Weekly quest reward",
  perWeekUsd: DEFAULT_REWARD.amount,
} as const;

/** What runs the DAO's streams: the refill of Operations and the streams it pays. */
export const STREAMS_BY = {
  name: "hourglass.box",
  url: "https://hourglass.box",
} as const;

export interface Service {
  name: string;
  /** What it is for. */
  kind: string;
  /** What it costs, in USD, each `every`. */
  usd: number;
  every: "month" | "year";
  /** How many of them are paid for. */
  count?: number;
}

/**
 * The services the DAO runs on, as its contributors' accounts state them. A
 * contributor pays them and is reimbursed from the Operations Safe.
 */
export const SERVICES: readonly Service[] = [
  { name: "Hetzner", kind: "Hosting", usd: 151.45, every: "month" },
  { name: "Mailing address", kind: "Mailing", usd: 20, every: "month" },
  { name: "Typefully", kind: "Subscription", usd: 18, every: "month" },
  { name: "X", kind: "Subscription", usd: 8, every: "month" },
  { name: "Google Workspace", kind: "Subscription", usd: 4.05, every: "month" },
  // intuition.box, atlas.box and hourglass.box: $120 each a year until now
  { name: "Domain names", kind: "3 domains", usd: 50, every: "year", count: 3 },
];

/** What a service costs a month, a yearly one spread over the year. */
export const servicePerMonthUsd = (service: Service): number =>
  (service.usd * (service.count ?? 1)) / (service.every === "year" ? 12 : 1);

export interface MonthlyMission {
  name: string;
  what: string;
  /** What it is budgeted a month, in USD. */
  perMonthUsd: number;
  /** Paid by one of the streams, so already counted among them. */
  streamed?: boolean;
  /** Who does it and is paid for it. */
  receiver: { name: string; address: Address };
}

/**
 * Missions: work proposed on the DAO's public board and paid when done. The
 * ones that come back every month have a budget; the others vary with what is
 * proposed and delivered.
 */
export const MISSIONS: {
  name: string;
  role: string;
  url: string;
  monthly: readonly MonthlyMission[];
} = {
  name: "Missions",
  role: "Recurring missions",
  /** The public board of missions. */
  url: "https://github.com/orgs/intuition-box/projects/21",
  monthly: [
    {
      name: "Mission 07",
      what: "Social media management",
      perMonthUsd: 300,
      streamed: true,
      receiver: {
        name: "Pixi",
        address: "0x9aFf7065f2734f1Bfe3f9b0E6b9576f425305ED8",
      },
    },
    {
      name: "Mission 08",
      what: "Community call recordings",
      perMonthUsd: 100,
      receiver: {
        name: "Wolfgang",
        address: "0xE2704C088CEe404428C532527A613E4d4504c7C0",
      },
    },
  ],
};

export interface StreamPayee {
  address: Address;
  name: string;
  role: string;
  /** What the stream is agreed to pay a month, in USD. */
  perMonthUsd: number;
}

/** Whom the Operations Safe streams to, the highest paid first. */
export const STREAM_PAYEES: readonly StreamPayee[] = [
  {
    address: "0xF3c0ce43A91648bcb17465a325031Ddf90294109",
    name: "Saulo",
    role: "Core contributor",
    perMonthUsd: 3000,
  },
  {
    address: "0x25d5C9DbC1E12163B973261A08739927E4F72BA8",
    name: "Zet",
    role: "Core contributor",
    perMonthUsd: 3000,
  },
  {
    address: "0x9aFf7065f2734f1Bfe3f9b0E6b9576f425305ED8",
    name: "Pixi",
    role: "Mission 07",
    perMonthUsd: 300,
  },
];

/** The name of a person the DAO pays regularly, by stream or by mission. */
export const payeeNameAt = (address: string): string | undefined =>
  streamPayeeAt(address)?.name ??
  MISSIONS.monthly.find(
    (mission) =>
      mission.receiver.address.toLowerCase() === address.toLowerCase(),
  )?.receiver.name;

export const streamPayeeAt = (address: string): StreamPayee | undefined =>
  STREAM_PAYEES.find(
    (payee) => payee.address.toLowerCase() === address.toLowerCase(),
  );
