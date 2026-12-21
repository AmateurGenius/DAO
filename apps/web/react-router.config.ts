import type { Config } from "@react-router/dev/config";

import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

/**
 * The documentation's pages as their `/docs` URLs: every MDX file under
 * `content/docs`, an `index.mdx` standing for its directory. The list is read
 * from the filesystem so a page added or renamed is pre-rendered without
 * touching this config (spec/plan/docs.md, "To do").
 */
function docsUrls(): string[] {
  const root = join(process.cwd(), "content/docs");
  const urls: string[] = [];
  const walk = (dir: string, prefix: string) => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) {
        walk(full, `${prefix}/${entry}`);
      } else if (entry.endsWith(".mdx")) {
        const slug = entry.slice(0, -".mdx".length);
        urls.push(slug === "index" ? prefix : `${prefix}/${slug}`);
      }
    }
  };
  walk(root, "/docs");
  return urls;
}

export default {
  appDirectory: "src",
  ssr: true,
  // The docs (ADR 0099) are pre-rendered to static HTML at build time, so
  // production serves them as static files; react-router-serve already serves
  // build/client statically, ahead of the request handler. The app's own pages
  // stay server-rendered. Concurrency keeps the pre-render quick.
  prerender: { paths: () => docsUrls(), concurrency: 4 },
  future: {
    // Vite scans every route module when the dev server starts and bundles
    // all their packages then, instead of finding one on a page's first visit
    // and reloading the page under it
    unstable_optimizeDeps: true,
  },
} satisfies Config;
