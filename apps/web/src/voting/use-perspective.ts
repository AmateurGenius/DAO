import { useSearchParams } from "react-router";

import { useAuth } from "@/lib/use-auth";

import { PERSPECTIVES, type Perspective } from "./ranking";

/**
 * The perspective a vote list is read from. It lives in the URL
 * (?view=members) so it can be linked to. Without one in the URL: `fallback`
 * when given, else the visitor's own vote once they have one, else everyone's.
 */
export function usePerspective({
  hasVoted,
  fallback,
}: {
  hasVoted: boolean;
  fallback?: Perspective;
}) {
  const { authenticated } = useAuth();
  const [params, setParams] = useSearchParams();
  // your own vote is a perspective once a wallet is connected
  const perspectives = authenticated
    ? PERSPECTIVES
    : PERSPECTIVES.filter((p) => p.value !== "mine");
  const view = params.get("view");
  const perspective: Perspective =
    view === "members" ||
    view === "global" ||
    (view === "mine" && authenticated)
      ? view
      : (fallback ?? (authenticated && hasVoted ? "mine" : "global"));
  const setPerspective = (next: Perspective) =>
    setParams(
      (prev) => {
        const updated = new URLSearchParams(prev);
        updated.set("view", next);
        return updated;
      },
      { replace: true, preventScrollReset: true },
    );
  return { perspective, perspectives, setPerspective };
}
