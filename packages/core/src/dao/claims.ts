import { MEMBER_ORGS } from "../quests/constants";

/**
 * What members decide beyond quests and membership, each a list of claims on
 * the DAO's atom: `(item, predicate, intuition.box)`, the same shape as a
 * membership, so one list and one vote show them all. Staking FOR or AGAINST
 * the claim is the vote. Atoms are found by label, never by a term id.
 */
export const DAO_CLAIMS = {
  value: {
    predicates: ["is value of"],
    noun: "value",
    plural: "values",
  },
  budgetLine: {
    predicates: ["is budget line of"],
    noun: "budget line",
    plural: "budget lines",
  },
} as const;

export type DaoClaimKind = keyof typeof DAO_CLAIMS;

/** The DAO's atom, as the object of every claim: the label a new claim uses. */
export const DAO_LABEL = MEMBER_ORGS[0];

/** Every claim of one kind, from anyone. Pure data, so a script reads the same claims as the app. */
export const daoClaimsWhere = (kind: DaoClaimKind) => ({
  predicate: { label: { _in: [...DAO_CLAIMS[kind].predicates] } },
  object: { label: { _in: MEMBER_ORGS } },
});

/** The longest name and description a proposed item may have. */
export const CLAIM_NAME_MAX = 80;
export const CLAIM_DESCRIPTION_MAX = 600;

/** What is wrong with a proposed item's name, or "" when it can be published. */
export function claimNameError(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return "Give it a name.";
  if (trimmed.length > CLAIM_NAME_MAX)
    return `Keep the name under ${CLAIM_NAME_MAX} characters.`;
  return "";
}

/** What is wrong with a proposed item's description, or "" when it can be published. */
export function claimDescriptionError(description: string): string {
  const trimmed = description.trim();
  if (!trimmed) return "Say what it means in a sentence or two.";
  if (trimmed.length > CLAIM_DESCRIPTION_MAX)
    return `Keep the description under ${CLAIM_DESCRIPTION_MAX} characters.`;
  return "";
}
