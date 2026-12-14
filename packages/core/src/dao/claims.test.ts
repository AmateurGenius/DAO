import { describe, expect, it } from "vitest";

import {
  CLAIM_DESCRIPTION_MAX,
  CLAIM_NAME_MAX,
  claimDescriptionError,
  claimNameError,
  DAO_LABEL,
  daoClaimsWhere,
} from "./claims";

describe("daoClaimsWhere", () => {
  it("reads values as claims on the DAO's atom, under either of its labels", () => {
    expect(daoClaimsWhere("value")).toEqual({
      predicate: { label: { _in: ["is value of"] } },
      object: { label: { _in: ["intuition.box", "Intuition Box"] } },
    });
  });

  it("keeps budget lines apart from values", () => {
    expect(daoClaimsWhere("budgetLine").predicate).toEqual({
      label: { _in: ["is budget line of"] },
    });
  });

  it("publishes new claims on the label the membership claims use", () => {
    expect(DAO_LABEL).toBe("intuition.box");
  });
});

describe("a proposed item", () => {
  it("needs a name", () => {
    expect(claimNameError("  ")).toBe("Give it a name.");
    expect(claimNameError("Open by default")).toBe("");
  });

  it("refuses a name too long to read in a list", () => {
    expect(claimNameError("a".repeat(CLAIM_NAME_MAX))).toBe("");
    expect(claimNameError("a".repeat(CLAIM_NAME_MAX + 1))).toMatch(/under 80/);
  });

  it("needs a description, of a bounded length", () => {
    expect(claimDescriptionError("")).toMatch(/what it means/);
    expect(claimDescriptionError("We publish what we decide.")).toBe("");
    expect(
      claimDescriptionError("a".repeat(CLAIM_DESCRIPTION_MAX + 1)),
    ).toMatch(/under 600/);
  });
});
