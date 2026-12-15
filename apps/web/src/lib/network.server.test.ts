// @vitest-environment node
import { INTUITION } from "@intuition-box/core/intuition/network";
import { describe, expect, it } from "vitest";

import { withRequestNetwork } from "./network.server";

const request = (cookie?: string) =>
  new Request("https://dao.intuition.box/", {
    headers: cookie ? { Cookie: cookie } : {},
  });

describe("withRequestNetwork: each request on its visitor's network", () => {
  it("runs a request on the network its cookie names", async () => {
    const chain = await withRequestNetwork(
      request("intuition-network=mainnet"),
      async () => {
        // still the request's network after an await
        await Promise.resolve();
        return INTUITION.chain.id;
      },
    );
    expect(chain).toBe(1155);
  });

  it("keeps two requests at once apart", async () => {
    const [a, b] = await Promise.all([
      withRequestNetwork(request("intuition-network=mainnet"), async () => {
        await new Promise((resolve) => setTimeout(resolve, 5));
        return INTUITION.key;
      }),
      withRequestNetwork(request(), async () => INTUITION.key),
    ]);
    expect([a, b]).toStrictEqual(["mainnet", "testnet"]);
  });

  it("is testnet outside a request", () => {
    expect(INTUITION.key).toBe("testnet");
  });
});
