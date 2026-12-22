import type { Hex } from "viem";
import { describe, expect, it } from "vitest";

import { coversQuest } from "./delegation-domain";

// Placeholders: never the deployed ids.
const DAO: Hex = `0x${"da".repeat(32)}`;
const COLLECTION: Hex = `0x${"c0".repeat(32)}`;
const QUEST: Hex = `0x${"0a".repeat(32)}`;
const OTHER_QUEST: Hex = `0x${"0b".repeat(32)}`;
/** A term some user-created triple links to the quest, the collection or the DAO. */
const TOPIC: Hex = `0x${"70".repeat(32)}`;

const WITH_DAO = { daoId: DAO, collectionId: COLLECTION };
const NO_DAO = { daoId: null, collectionId: COLLECTION };

describe("coversQuest: what a link’s domain covers, as QuestVoteEnforcer checks it (ADRs 0031, 0112)", () => {
  it.each<[string, Hex, Hex, boolean]>([
    ["the DAO covers a quest", DAO, QUEST, true],
    ["the DAO covers any other quest", DAO, OTHER_QUEST, true],
    ["the quests collection covers a quest", COLLECTION, QUEST, true],
    [
      "the quests collection covers any other quest",
      COLLECTION,
      OTHER_QUEST,
      true,
    ],
    ["one quest covers itself", QUEST, QUEST, true],
    ["one quest does not cover another", QUEST, OTHER_QUEST, false],
    [
      "a term a user-created triple links to the quest covers nothing",
      TOPIC,
      QUEST,
      false,
    ],
  ])("with the DAO level: %s", (_label, domainId, questId, covers) => {
    expect(coversQuest(WITH_DAO, domainId, questId)).toBe(covers);
  });

  it.each<[string, Hex, Hex, boolean]>([
    ["the DAO’s id is any other term: it covers nothing", DAO, QUEST, false],
    ["the quests collection covers a quest", COLLECTION, QUEST, true],
    ["one quest covers itself", QUEST, QUEST, true],
    ["one quest does not cover another", QUEST, OTHER_QUEST, false],
  ])("with no DAO level: %s", (_label, domainId, questId, covers) => {
    expect(coversQuest(NO_DAO, domainId, questId)).toBe(covers);
  });

  it("compares term ids whatever their case: the manifest lowercases them, a link’s args may not", () => {
    expect(coversQuest(WITH_DAO, `0x${"DA".repeat(32)}`, QUEST)).toBe(true);
    expect(coversQuest(WITH_DAO, `0x${"C0".repeat(32)}`, QUEST)).toBe(true);
    expect(coversQuest(WITH_DAO, `0x${"0A".repeat(32)}`, QUEST)).toBe(true);
  });
});
