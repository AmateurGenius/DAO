// @vitest-environment node
import { afterEach, describe, expect, it } from "vitest";

import {
  INTUITION,
  INTUITION_NETWORKS,
  networkFromCookies,
  setNetworkResolver,
  toNetworkKey,
} from "./network";

/** Plan step 1: the app runs on the indexed Intuition vaults, which support approvals (ADR 0012). */
describe("Intuition networks", () => {
  it("keeps testnet on the indexed MultiVault", () => {
    expect(INTUITION_NETWORKS.testnet.multivault).toBe(
      "0x2Ece8D4dEdcB9918A398528f3fa4688b1d2CAB91",
    );
    expect(INTUITION_NETWORKS.testnet.chain.id).toBe(13579);
  });

  it("keeps mainnet on its v1.1.0 MultiVault", () => {
    expect(INTUITION_NETWORKS.mainnet.multivault).toBe(
      "0x6E35cF57A41fA15eA0EaE9C33e751b01A784Fe7e",
    );
    expect(INTUITION_NETWORKS.mainnet.chain.id).toBe(1155);
  });
});

describe("the network a visitor chooses", () => {
  afterEach(() => setNetworkResolver(() => undefined));

  it("reads the choice from the cookies, testnet by default", () => {
    expect(networkFromCookies("a=1; intuition-network=mainnet; b=2")).toBe(
      "mainnet",
    );
    expect(networkFromCookies("intuition-network=testnet")).toBe("testnet");
    expect(networkFromCookies("")).toBe("testnet");
    expect(networkFromCookies(null)).toBe("testnet");
    // anything else is not a network: the default
    expect(networkFromCookies("intuition-network=polygon")).toBe("testnet");
    expect(toNetworkKey(undefined)).toBe("testnet");
  });

  it("reads the active network each time a field is read", () => {
    let current: "testnet" | "mainnet" = "testnet";
    setNetworkResolver(() => current);
    expect(INTUITION.chain.id).toBe(13579);
    current = "mainnet";
    expect(INTUITION.chain.id).toBe(1155);
    expect(INTUITION.multivault).toBe(INTUITION_NETWORKS.mainnet.multivault);
    expect(INTUITION.currencySymbol).toBe("TRUST");
  });

  it("is testnet when nothing chose", () => {
    setNetworkResolver(() => undefined);
    expect(INTUITION.key).toBe("testnet");
  });
});
