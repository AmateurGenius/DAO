import { useMemo } from "react";
import { Link, useParams } from "react-router";

import { sharesOf } from "@intuition-box/core/intuition/queries";
import { wholePercents } from "@intuition-box/core/quests/score-standings";

import { CarriedVoices } from "@/delegation/carried-voices";
import { getUser } from "@/lib/auth.server";
import { useAuth } from "@/lib/use-auth";
import { MemberBreakdown } from "@/quests/member-breakdown";
import { questReward } from "@/quests/reward";
import { useMemberNames } from "@/quests/use-member-names";
import { useQuestOutcome } from "@/quests/use-quest-outcome";
import { useQuestTriples } from "@/quests/use-quest-triples";
import { questSchedule, useQuestAtom } from "@/quests/use-quests";
import { PerspectiveSelect } from "@/voting/perspective";
import { globalRanking, membersRanking, MINE } from "@/voting/ranking";
import { StakeDistribution } from "@/voting/stake-distribution";
import { usePerspective } from "@/voting/use-perspective";

import type { Route } from "./+types/quest-vote";

export async function loader({ request }: Route.LoaderArgs) {
  // Anyone can browse submissions and votes; voting itself asks to connect.
  const user = await getUser(request);
  return { userAddress: user?.wallet?.address ?? undefined };
}

const PLACES = ["1st", "2nd", "3rd"];
const fmtAmount = (n: number) =>
  n.toLocaleString(undefined, { maximumFractionDigits: 2 });

export default function VotePage({ loaderData }: Route.ComponentProps) {
  const { userAddress } = loaderData;
  // `id` is the quest atom term_id (bytes32 hex), never Number() it
  const { id } = useParams();
  const { triplesData, loading, error } = useQuestTriples({
    questId: id,
    userAddress,
  });
  // an ended quest: same page, read-only, the members' votes as they stood at the close
  const { atom } = useQuestAtom(id);
  const { status, end, timeZone } = questSchedule(atom?.as_subject_triples);
  const closed = status === "past";
  const members = useQuestOutcome({ questId: id, end });
  const nameOf = useMemberNames();
  // what each winning entry gets: its place, its share of the reward and the amount
  const reward = questReward(atom?.as_subject_triples);
  const winners = members.standings.filter((s) => s.split > 0);
  const winnerPercents = wholePercents(winners.map((w) => w.split));
  const prizes = new Map(
    winners.map((w, i) => [
      w.tripleId,
      {
        place: PLACES[i],
        percent: winnerPercents[i],
        amount: reward ? reward.amount * w.split : null,
      },
    ]),
  );
  const { authenticated } = useAuth();
  const hasVoted = (triplesData?.triples ?? []).some(
    (t) => sharesOf(t.positions) > 0n || sharesOf(t.counter_positions) > 0n,
  );
  // Default: everyone's votes; someone who already voted starts from their own.
  const { perspective, perspectives, setPerspective } = usePerspective({
    hasVoted,
    // an ended quest opens on the ranking that decided the reward
    fallback: closed ? "members" : undefined,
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
          : globalRanking(triplesData?.triples ?? []),
    [
      perspective,
      triplesData,
      members.standings,
      members.memberVoters,
      members.isLoading,
    ],
  );

  if (loading) {
    return <div className="p-4">Loading entries…</div>;
  }

  if (error) {
    return (
      <div className="p-4 text-danger">
        Entries couldn’t be loaded: {String(error)}
      </div>
    );
  }

  if (!triplesData?.triples.length) {
    return (
      <div className="p-4 text-muted">
        No entries to vote on for this quest yet.
      </div>
    );
  }

  return (
    <div className="mt-2 flex flex-col gap-4">
      {closed && (
        <div
          role="status"
          className="mx-auto w-full max-w-4xl rounded-lg border border-line bg-surface px-4 py-3 text-sm text-muted"
        >
          <span className="font-medium text-contrast">Voting is closed</span>
          {end && (
            <>
              {" "}
              since{" "}
              <span className="font-mono tabular-nums">
                {end.toLocaleDateString(undefined, {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                  timeZone,
                })}
              </span>
            </>
          )}
          . New stakes no longer count; you can still redeem yours.{" "}
          <Link
            to="../overview"
            relative="path"
            className="text-primary hover:underline"
          >
            See the results
          </Link>
        </div>
      )}
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-2 @xl:flex-row @xl:items-center @xl:justify-between">
        <p className="text-sm text-muted">
          {closed ? (
            perspective === "mine" ? (
              "Your stake on this quest, as it stands now."
            ) : perspective === "global" ? (
              "Everyone’s stakes on this quest, as they stand now."
            ) : (
              <>
                How {members.memberVoters} of {members.memberCount} members
                voted, one vote each
                {members.source === "snapshot"
                  ? ", counted at the close"
                  : ", from current positions"}
                . Each card shows the members’ total and how much of their vote
                each member gave it. This ranking decided the{" "}
                <Link
                  to="../overview"
                  relative="path"
                  className="text-primary hover:underline"
                >
                  reward split
                </Link>
                .
              </>
            )
          ) : perspective === "mine" ? (
            "Your current vote. Adjust the sliders and update it."
          ) : perspective === "global" ? (
            "Everyone’s votes, as a starting point: adjust the sliders to make them yours, then vote."
          ) : (
            <>
              How {members.memberVoters} of {members.memberCount} members voted,
              one vote each, as a starting point. This ranking decides the{" "}
              <Link
                to="../details"
                relative="path"
                className="text-primary hover:underline"
              >
                reward split
              </Link>
              .
            </>
          )}
        </p>
        <PerspectiveSelect
          perspective={perspective}
          perspectives={perspectives}
          onChange={setPerspective}
        />
      </div>
      <StakeDistribution
        questId={id}
        triplesData={triplesData}
        userAddress={userAddress}
        ranking={ranking}
        closed={closed}
        renderBeside={
          closed && !members.isLoading
            ? (tripleId) => {
                const prize = prizes.get(tripleId);
                return prize ? (
                  <span className="inline-flex flex-wrap items-baseline gap-x-2 text-sm">
                    <span className="rounded-full border border-primary/40 bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
                      {prize.place} place
                    </span>
                    {prize.amount !== null && reward && (
                      <span className="font-mono text-base font-semibold text-contrast tabular-nums">
                        {fmtAmount(prize.amount)}{" "}
                        <span className="text-sm font-normal text-muted">
                          {reward.unit}
                        </span>
                      </span>
                    )}
                    <span className="text-muted">
                      {prize.percent}% of the reward
                    </span>
                  </span>
                ) : (
                  <span className="text-sm text-subtle">
                    Not in the top 3: no reward
                  </span>
                );
              }
            : undefined
        }
        renderExtra={
          closed && perspective === "members" && !members.isLoading
            ? (tripleId) => (
                <MemberBreakdown
                  votes={members.votes.byEntry.get(tripleId)}
                  nameOf={nameOf}
                />
              )
            : undefined
        }
      />
      {/* the delegate's voices, after its own vote (spec/plan/delegate-phase.md) */}
      {id && authenticated && !closed && (
        <CarriedVoices questId={id} triples={triplesData.triples} />
      )}
    </div>
  );
}
