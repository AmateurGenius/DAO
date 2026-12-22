import type { Hex } from "viem";

import type { QuestVoteEnforcerConfig } from "./quest-vote-enforcer";

/**
 * A delegation's domain (spec/CONTEXT.md "Domain", ADRs 0031, 0112), as
 * `QuestVoteEnforcer` checks it: the DAO, the quests collection (the
 * `Intuition.box Quest` atom) or one quest. The DAO and the collection are
 * term ids the deployment fixes; no level comes from a triple, since anyone
 * can create one.
 */

/** The levels a deployment fixes; `daoId` is null where it has no DAO level. */
export type DomainLevels = Pick<
  QuestVoteEnforcerConfig,
  "daoId" | "collectionId"
>;

const same = (a: Hex, b: Hex) => a.toLowerCase() === b.toLowerCase();

/**
 * Whether a link on `domainId` covers `questId`: the domain is the DAO, the
 * collection or the quest itself, as the enforcer's `_validateDomain` decides
 * once the quest is in the collection. Without a DAO level, the DAO's id is
 * any other term and covers nothing.
 */
export function coversQuest(
  { daoId, collectionId }: DomainLevels,
  domainId: Hex,
  questId: Hex,
): boolean {
  return (
    same(domainId, questId) ||
    same(domainId, collectionId) ||
    (daoId !== null && same(domainId, daoId))
  );
}
