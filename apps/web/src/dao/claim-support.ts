import {
  vaultOf,
  type GetTriplesWithPositionsData,
} from "@intuition-box/core/intuition/queries";
import { formatEther } from "viem";

type Claim = GetTriplesWithPositionsData["triples"][number];

/** What one claim is about and how backed it is, in TRUST, for the pages that list claims. */
export interface ClaimSupport {
  id: string;
  name: string;
  description?: string;
  for: number;
  against: number;
  /** How many accounts hold a stake on either side. */
  backers: number;
}

export function claimSupport(claim: Claim): ClaimSupport {
  const forVault = vaultOf(claim.term);
  const againstVault = vaultOf(claim.counter_term);
  return {
    id: claim.term_id,
    name: claim.subject?.label ?? "",
    description: claim.subject?.value?.thing?.description || undefined,
    for: Number(formatEther(BigInt(forVault?.total_assets ?? "0"))),
    against: Number(formatEther(BigInt(againstVault?.total_assets ?? "0"))),
    backers:
      (forVault?.position_count ?? 0) + (againstVault?.position_count ?? 0),
  };
}

/** Most net support first; ties keep the list's order. */
export const byNetSupport = (a: ClaimSupport, b: ClaimSupport) =>
  b.for - b.against - (a.for - a.against);
