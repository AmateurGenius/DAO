import { pageMeta } from "@/lib/page-meta";
import { QuestsPage } from "@/quests/quests-page";

import type { Route } from "./+types/quests";

export const meta: Route.MetaFunction = ({ matches }) =>
  pageMeta(
    "Quests",
    "One quest every week. Members take it on, and the community picks the winners and splits the reward, on the Intuition graph.",
    matches,
  );

// Data comes from the Intuition V2 indexer via src/intuition (react-query);
// the QueryClientProvider is supplied by the root layout.
export default function Quests() {
  return <QuestsPage />;
}
