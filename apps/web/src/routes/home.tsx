import { Home } from "@/home/home";
import { getTreasury } from "@/treasury/treasury.server";

import type { Route } from "./+types/home";

export async function loader() {
  // the home page shows without the treasury's figure when Ethereum cannot be read
  try {
    const treasury = await getTreasury();
    // every Safe unread leaves a total of zero that would read as an empty treasury
    const read = treasury.safes.some((safe) => safe.threshold !== null);
    return { treasuryUsd: read ? treasury.totalUsd : null };
  } catch {
    return { treasuryUsd: null };
  }
}

// The rest comes from the Intuition V2 indexer via src/intuition (react-query);
// the QueryClientProvider is supplied by the root layout.
export default function App({ loaderData }: Route.ComponentProps) {
  return <Home treasuryUsd={loaderData.treasuryUsd} />;
}
