import { createRoutesStub } from "react-router";

import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import Values from "./values";

type Claims = {
  data?: { triples: unknown[] };
  isLoading: boolean;
  error: unknown;
};
const claims = vi.fn<() => Claims>();

vi.mock("@/lib/auth.server", () => ({ getUser: vi.fn<() => null>() }));
vi.mock("@/dao/dao-claims", () => ({ useDaoClaims: () => claims() }));
// the vote reaches the wallet and the indexer; it is not under test here
vi.mock("@/dao/claim-vote", () => ({
  ClaimVote: ({ kind }: { kind: string }) => <p>the vote on each {kind}</p>,
}));

const renderValues = () => {
  const Stub = createRoutesStub([
    {
      path: "/values",
      Component: Values,
      loader: () => ({ userAddress: undefined }),
      // the stub runs the loader before the first render, as a page load would
      HydrateFallback: () => null,
    },
  ]);
  return render(<Stub initialEntries={["/values"]} />);
};

beforeEach(() => {
  claims.mockReturnValue({
    data: { triples: [] },
    isLoading: false,
    error: null,
  });
});

describe("Values", () => {
  it("invites the first value when none is proposed, in the composer over this page", async () => {
    renderValues();
    expect(await screen.findByText("No value proposed yet")).toBeTruthy();
    const links = screen.getAllByRole("link", { name: "Propose a value" });
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/values?new=value",
      "/values?new=value",
    ]);
  });

  it("lists the proposed values to stake on", async () => {
    claims.mockReturnValue({
      data: { triples: [{ term_id: "0x1" }] },
      isLoading: false,
      error: null,
    });
    renderValues();
    expect(await screen.findByText("the vote on each value")).toBeTruthy();
    expect(screen.queryByText("No value proposed yet")).toBeNull();
  });

  it("says so when the values cannot be loaded", async () => {
    claims.mockReturnValue({ isLoading: false, error: new Error("down") });
    renderValues();
    expect(
      await screen.findByText("Values couldn’t be loaded. Refresh the page."),
    ).toBeTruthy();
  });
});
