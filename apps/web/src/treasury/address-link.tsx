import { explorerAddressUrl } from "@intuition-box/core/treasury/safes";
import type { Address } from "viem";

import { shortAddress } from "@/components/account";

export interface AddressLinkProps {
  address: Address;
  /** Shown in place of the shortened address, for an address with a known role. */
  label?: string;
}

/** An Ethereum address, shortened, linking to its page on Etherscan. */
export function AddressLink({ address, label }: AddressLinkProps) {
  return (
    <a
      href={explorerAddressUrl(address)}
      target="_blank"
      rel="noreferrer"
      title={address}
      className={`${label ? "" : "font-mono "}rounded-sm text-muted underline-offset-4 hover:text-contrast hover:underline focus-visible:ring-2 focus-visible:ring-focus/50 focus-visible:outline-hidden`}
    >
      {label ?? shortAddress(address)}
    </a>
  );
}
