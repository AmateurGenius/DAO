import { createRoutesStub } from "react-router";

import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import Budget from "./budget";

const ETHER = 10n ** 18n;
type Claims = {
  data?: { triples: unknown[] };
  isLoading: boolean;
  error: unknown;
};
const claims = vi.fn<() => Claims>();

vi.mock("@/lib/auth.server", () => ({ getUser: vi.fn<() => null>() }));
vi.mock("@/treasury/treasury.server", () => ({
  getTreasury: vi.fn<() => never>(),
}));
vi.mock("@/dao/dao-claims", () => ({ useDaoClaims: () => claims() }));
// the vote list reaches the wallet and the indexer; it is not under test here
vi.mock("@/voting/stake-distribution", () => ({
  StakeDistribution: () => <p>the vote list</p>,
}));

const line = (
  id: string,
  name: string,
  forTrust: bigint,
  againstTrust = 0n,
) => ({
  term_id: id,
  subject: { label: name },
  term: {
    vaults: [
      { total_assets: (forTrust * ETHER).toString(), position_count: 1 },
    ],
  },
  counter_term: {
    vaults: [
      { total_assets: (againstTrust * ETHER).toString(), position_count: 0 },
    ],
  },
});

const FLOWS = [
  { month: "2026-12", in: 0, out: 2_500 },
  { month: "2026-11", in: 10_000, out: 9_000 },
  { month: "2026-10", in: 0, out: 400 },
];

const renderBudget = (data: object = {}) => {
  const Stub = createRoutesStub([
    {
      path: "/budget",
      Component: Budget,
      loader: () => ({
        userAddress: undefined,
        flows: FLOWS,
        flowsSince: null,
        flowsRead: true,
        ...data,
      }),
      // the stub runs the loader before the first render, as a page load would
      HydrateFallback: () => null,
    },
  ]);
  return render(<Stub initialEntries={["/budget"]} />);
};

beforeEach(() => {
  claims.mockReturnValue({
    data: { triples: [] },
    isLoading: false,
    error: null,
  });
});

describe("Budget", () => {
  it("shows the split in force and the part members already decide", async () => {
    renderBudget();
    expect(await screen.findByText("Core contributors")).toBeTruthy();
    expect(screen.getByText("$6,000")).toBeTruthy();
    expect(screen.getByText("Grants, bounties and missions")).toBeTruthy();
    expect(screen.getByText("$4,000")).toBeTruthy();
    expect(
      screen.getByText("Members already decide about $1,000 of it."),
    ).toBeTruthy();
  });

  it("lists what the Safes received and paid each month, against the budget", async () => {
    renderBudget();
    const row = (await screen.findByText("November 2026")).closest("tr")!;
    expect(within(row).getByText("$10,000")).toBeTruthy();
    expect(within(row).getByText("$9,000")).toBeTruthy();
    expect(within(row).getByText("90%")).toBeTruthy();
  });

  it("leaves out the months the Safes’ history only covers in part", async () => {
    renderBudget({ flowsSince: "2026-11-14T10:00:00.000Z" });
    expect(await screen.findByText("December 2026")).toBeTruthy();
    expect(screen.queryByText("November 2026")).toBeNull();
    expect(screen.queryByText("October 2026")).toBeNull();
  });

  it("says so when the Safes could not be read, and still shows the rest", async () => {
    renderBudget({ flows: [], flowsRead: false });
    expect(
      await screen.findByText(/The Safes couldn’t be read just now/),
    ).toBeTruthy();
    expect(screen.getByText("Core contributors")).toBeTruthy();
  });

  it("invites the first budget line, in the composer over this page", async () => {
    renderBudget();
    expect(await screen.findByText("No budget line proposed yet")).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "Propose a budget line" })
        .getAttribute("href"),
    ).toBe("/budget?new=budget");
  });

  it("turns members’ stakes into the split they ask for", async () => {
    claims.mockReturnValue({
      data: {
        triples: [
          line("0xa", "Community events", 10n),
          line("0xb", "Builders’ missions", 40n, 10n),
        ],
      },
      isLoading: false,
      error: null,
    });
    renderBudget();
    const asked = await screen.findByRole("list", {
      name: "The split members ask for",
    });
    const rows = within(asked).getAllByRole("listitem");
    // most net support first: 30 of 40, then 10 of 40
    expect(rows[0].textContent).toContain("Builders’ missions");
    expect(rows[0].textContent).toContain("75% · $7,500");
    expect(rows[1].textContent).toContain("Community events");
    expect(rows[1].textContent).toContain("25% · $2,500");
    expect(screen.getByText("the vote list")).toBeTruthy();
  });
});
