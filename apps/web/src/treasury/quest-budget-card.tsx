import { Link } from "react-router";

import { QUEST_BUDGET } from "@intuition-box/core/treasury/funding";

import { formatUsdWhole } from "./format";

/**
 * The quest budget beside the streams: the fourth thing the Operations Safe
 * pays for. Not a stream: the signers pay a quest's winners when it closes,
 * so its payments are among the other payments.
 */
export function QuestBudgetCard() {
  return (
    <article className="rounded-lg border border-edge bg-surface p-5">
      <h3 className="font-medium text-contrast">{QUEST_BUDGET.name}</h3>
      <p className="text-sm text-muted">{QUEST_BUDGET.role}</p>
      <p className="mt-3 font-mono text-2xl font-semibold text-contrast tabular-nums">
        ~{formatUsdWhole((QUEST_BUDGET.perWeekUsd * 52) / 12)}
        <span className="ml-1.5 font-sans text-sm font-normal text-muted">
          / month
        </span>
      </p>
      <p className="mt-1 text-xs text-subtle">
        {formatUsdWhole(QUEST_BUDGET.perWeekUsd)} a week agreed
      </p>
      <p className="mt-3 text-sm">
        <Link
          to="/quests"
          className="rounded-sm text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-focus/50 focus-visible:outline-hidden"
        >
          See the quests
        </Link>
      </p>
    </article>
  );
}
