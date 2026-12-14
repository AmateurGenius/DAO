import { useMemo } from "react";

import { DAO_CLAIMS, type DaoClaimKind } from "@intuition-box/core/dao/claims";
import {
  sharesOf,
  type GetTriplesWithPositionsData,
} from "@intuition-box/core/intuition/queries";

import { PerspectiveSelect } from "@/voting/perspective";
import { globalRanking, membersRanking, MINE } from "@/voting/ranking";
import { StakeDistribution } from "@/voting/stake-distribution";
import { usePerspective } from "@/voting/use-perspective";

import { useDaoStandings } from "./dao-claims";

/**
 * The vote on the DAO's claims of one kind, laid out as a quest's vote: the
 * perspective it is read from (everyone's stakes, the members' vote, your own),
 * then the claims, each with its percentage in that perspective.
 */
export function ClaimVote({
  kind,
  triplesData,
  userAddress,
  stakes,
}: {
  kind: DaoClaimKind;
  triplesData: GetTriplesWithPositionsData;
  userAddress: string | undefined;
  /** what staking FOR and AGAINST says, for the line above the list */
  stakes: string;
}) {
  const { noun, plural } = DAO_CLAIMS[kind];
  const members = useDaoStandings(kind);
  const hasVoted = triplesData.triples.some(
    (t) => sharesOf(t.positions) > 0n || sharesOf(t.counter_positions) > 0n,
  );
  const { perspective, perspectives, setPerspective } = usePerspective({
    hasVoted,
  });

  const ranking = useMemo(
    () =>
      perspective === "members"
        ? membersRanking({
            standings: members.standings,
            memberVoters: members.memberVoters,
            isLoading: members.isLoading,
          })
        : perspective === "mine"
          ? MINE
          : globalRanking(triplesData.triples),
    [
      perspective,
      triplesData,
      members.standings,
      members.memberVoters,
      members.isLoading,
    ],
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-2 @xl:flex-row @xl:items-center @xl:justify-between">
        <p className="text-sm text-muted">
          {perspective === "mine"
            ? "Your current vote. Adjust the sliders and update it."
            : perspective === "global"
              ? `Everyone’s stakes: each ${noun} shows its part of all the stake on the ${plural}. Adjust the sliders to make them yours, then vote.`
              : members.isLoading
                ? "Loading the members’ vote…"
                : `How ${members.memberVoters} of ${members.memberCount} members voted, one vote each: each ${noun} shows the part of a member’s vote it got, on average.`}
        </p>
        <PerspectiveSelect
          perspective={perspective}
          perspectives={perspectives}
          onChange={setPerspective}
        />
      </div>
      <StakeDistribution
        triplesData={triplesData}
        userAddress={userAddress}
        ranking={ranking}
        claimHint={{ noun, stakes }}
      />
    </div>
  );
}
