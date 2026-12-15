import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ProposeClaimForm } from "./propose-claim-form";

const propose =
  vi.fn<
    (
      item: { name: string; description: string },
      stake: bigint,
    ) => Promise<{ tripleId: string; created: boolean; hash: string }>
  >();

vi.mock("./dao-claims", () => ({
  useProposeClaim: () => propose,
}));
vi.mock("@/components/use-tx-action", () => ({
  // runs the action at once, as a connected wallet that signs would
  useTxAction: () => ({
    state: { kind: "idle" },
    authenticated: true,
    run: (action: () => Promise<void>) => action(),
    reset: () => {},
  }),
}));
vi.mock("@/intuition/multivault", () => ({
  useProtocolConfig: () => ({
    data: {
      minDeposit: 10n ** 15n,
      atomCost: 10n ** 16n,
      tripleCost: 2n * 10n ** 16n,
    },
  }),
}));
vi.mock("@/intuition/indexer", () => ({
  refreshAfterTx: vi.fn<() => Promise<void>>(() => Promise.resolve()),
}));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({}) }));

const fill = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => {
  propose.mockReset();
  propose.mockResolvedValue({ tripleId: "0x1", created: true, hash: "0xh" });
});

describe("Proposing a value", () => {
  it("says what it publishes and what it costs before anything is signed", () => {
    render(<ProposeClaimForm kind="value" />);
    expect(screen.getByText("is value of")).toBeTruthy();
    // the atom, the claim and the default stake of 0.01
    expect(screen.getByText(/0\.04/)).toBeTruthy();
    expect(screen.getByText(/in two transactions/)).toBeTruthy();
  });

  it("publishes the name and the description, trimmed by the hook, with the stake", async () => {
    render(<ProposeClaimForm kind="value" />);
    fill("Value", "Open by default");
    fill("What it means", "We publish what we decide.");
    fireEvent.click(screen.getByRole("button", { name: "Propose and stake" }));
    await waitFor(() => expect(propose).toHaveBeenCalledTimes(1));
    expect(propose).toHaveBeenCalledWith(
      { name: "Open by default", description: "We publish what we decide." },
      10n ** 16n,
    );
    expect(await screen.findByText(/Proposed “Open by default”/)).toBeTruthy();
  });

  it("sends nothing without a name and a description, and says what is missing", () => {
    render(<ProposeClaimForm kind="value" />);
    fireEvent.click(screen.getByRole("button", { name: "Propose and stake" }));
    expect(propose).not.toHaveBeenCalled();
    expect(screen.getByText("Give it a name.")).toBeTruthy();
    expect(
      screen.getByText("Say what it means in a sentence or two."),
    ).toBeTruthy();
  });

  it("refuses a stake under the protocol’s minimum", () => {
    render(<ProposeClaimForm kind="value" />);
    fill("Value", "Open by default");
    fill("What it means", "We publish what we decide.");
    fill(/Your FOR stake/, "0.0001");
    fireEvent.click(screen.getByRole("button", { name: "Propose and stake" }));
    expect(propose).not.toHaveBeenCalled();
    expect(screen.getByText(/At least 0\.001/)).toBeTruthy();
  });

  it("says a stake was added when the same value was already proposed", async () => {
    propose.mockResolvedValue({ tripleId: "0x1", created: false, hash: "0xh" });
    render(<ProposeClaimForm kind="value" />);
    fill("Value", "Open by default");
    fill("What it means", "We publish what we decide.");
    fireEvent.click(screen.getByRole("button", { name: "Propose and stake" }));
    expect(await screen.findByText(/Staked on “Open by default”/)).toBeTruthy();
  });
});

describe("Proposing a budget line", () => {
  it("publishes it under its own predicate", () => {
    render(<ProposeClaimForm kind="budgetLine" />);
    expect(screen.getByText("is budget line of")).toBeTruthy();
    expect(screen.getByLabelText("Budget line")).toBeTruthy();
  });
});
