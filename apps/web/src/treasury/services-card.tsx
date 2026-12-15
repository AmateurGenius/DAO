import {
  SERVICES,
  servicePerMonthUsd,
} from "@intuition-box/core/treasury/funding";

import { formatUsd, formatUsdWhole } from "./format";

/**
 * What the DAO runs on: hosting, domains, subscriptions. Not a stream: a
 * contributor pays each one and is reimbursed, so the payments are among the
 * other payments.
 */
export function ServicesCard() {
  const perMonth = SERVICES.reduce(
    (sum, service) => sum + servicePerMonthUsd(service),
    0,
  );
  return (
    <article className="rounded-lg border border-edge bg-surface p-5">
      <h3 className="font-medium text-contrast">Services</h3>
      <p className="text-sm text-muted">Operating costs, reimbursed</p>
      <p className="mt-3 font-mono text-2xl font-semibold text-contrast tabular-nums">
        ~{formatUsdWhole(perMonth)}
        <span className="ml-1.5 font-sans text-sm font-normal text-muted">
          / month
        </span>
      </p>
      <dl className="mt-4">
        {SERVICES.map((service) => (
          <div
            key={service.name}
            className="flex items-baseline justify-between gap-3 border-t border-line py-2 text-sm"
          >
            <dt className="min-w-0">
              <span className="block truncate text-contrast">
                {service.name}
              </span>
              <span className="block text-xs text-subtle">{service.kind}</span>
            </dt>
            <dd className="shrink-0 font-mono text-contrast tabular-nums">
              {formatUsd(service.usd)}
              <span className="block text-end font-sans text-xs text-muted">
                {service.count ? "each " : ""}a {service.every}
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </article>
  );
}
