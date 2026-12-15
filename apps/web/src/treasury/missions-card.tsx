import { MISSIONS } from "@intuition-box/core/treasury/funding";

import { formatUsdWhole } from "./format";

/**
 * The missions beside the quests: paid by the signers when the work is
 * delivered, so their payments are among the other payments. The ones that
 * come back every month are budgeted and listed; the others vary.
 */
export function MissionsCard() {
  const perMonth = MISSIONS.monthly.reduce(
    (sum, mission) => sum + mission.perMonthUsd,
    0,
  );
  return (
    <article className="rounded-lg border border-edge bg-surface p-5">
      <h3 className="font-medium text-contrast">{MISSIONS.name}</h3>
      <p className="text-sm text-muted">{MISSIONS.role}</p>
      <p className="mt-3 font-mono text-2xl font-semibold text-contrast tabular-nums">
        ~{formatUsdWhole(perMonth)}
        <span className="ml-1.5 font-sans text-sm font-normal text-muted">
          / month
        </span>
      </p>
      <p className="mt-1 text-xs text-subtle">
        The other missions vary and are not budgeted
      </p>
      <ul className="mt-4">
        {MISSIONS.monthly.map((mission) => (
          <li
            key={mission.name}
            className="border-t border-line py-2 text-sm text-muted"
          >
            <span className="flex items-baseline justify-between gap-3">
              <span className="text-contrast">{mission.name}</span>
              <span className="font-mono text-contrast tabular-nums">
                {formatUsdWhole(mission.perMonthUsd)}
              </span>
            </span>
            {mission.what}
            <span className="block text-xs text-subtle">
              Paid to {mission.receiver.name}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-sm">
        <a
          href={MISSIONS.url}
          target="_blank"
          rel="noreferrer"
          className="rounded-sm text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-focus/50 focus-visible:outline-hidden"
        >
          See the missions
        </a>
      </p>
    </article>
  );
}
