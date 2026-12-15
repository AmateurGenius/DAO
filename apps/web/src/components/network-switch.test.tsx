import { setNetworkResolver } from "@intuition-box/core/intuition/network";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { MainnetWarning, NetworkSwitch } from "./network-switch";

describe("the network switch and the mainnet warning", () => {
  afterEach(() => setNetworkResolver(() => undefined));

  it("shows testnet chosen, and no warning, by default", () => {
    render(
      <>
        <NetworkSwitch />
        <MainnetWarning />
      </>,
    );
    expect(
      screen
        .getByRole("button", { name: "Testnet" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    expect(screen.queryByText(/You are on Intuition mainnet/)).toBeNull();
  });

  it("warns on mainnet that the app is not ready for a main wallet", () => {
    setNetworkResolver(() => "mainnet");
    render(<MainnetWarning />);
    expect(screen.getByText("You are on Intuition mainnet")).toBeTruthy();
    expect(
      screen.getByText(/Don’t use it on mainnet for your main wallet yet/),
    ).toBeTruthy();
  });
});
