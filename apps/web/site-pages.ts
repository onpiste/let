import { cpSync, existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import type { Plugin } from "vite";

/** apps/site's build: the landing page, blog and legal pages. */
const SITE_DIST = fileURLToPath(new URL("../site/dist", import.meta.url));

/** The file a URL path names in the site's build, if there is one. */
function siteFile(pathname: string) {
  const path = join(SITE_DIST, decodeURIComponent(pathname));
  if (!path.startsWith(SITE_DIST) || !existsSync(path)) return null;
  if (statSync(path).isFile()) return path;
  const index = join(path, "index.html");
  return existsSync(index) ? index : null;
}

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".png": "image/png",
  ".svg": "image/svg+xml"
};

/**
 * Ships apps/site's static pages with the app, so one Worker serves both
 * (the Worker picks landing or app at "/", apps/server/src/http/landing.ts).
 * `bun run build` builds the site first; in `vite dev` its last build is
 * served from disk, so run `bun run --filter @runlet/site build` after editing
 * it (or `bun run --filter @runlet/site dev` to work on it alone).
 */
export function sitePages(): Plugin {
  return {
    name: "runlet-site-pages",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const pathname = new URL(req.url ?? "/", "http://dev").pathname;
        // "/" is the app's; the Worker serves the landing page there.
        const file = pathname === "/" ? null : siteFile(pathname);
        if (!file) return next();
        const type = TYPES[file.slice(file.lastIndexOf("."))];
        if (type) res.setHeader("Content-Type", type);
        res.end(readFileSync(file));
        return undefined;
      });
    },
    writeBundle(options) {
      // Only the client build holds the static assets.
      if (this.environment.name !== "client" || !options.dir) return;
      if (!existsSync(SITE_DIST)) {
        this.error(
          "apps/site isn't built: run `bun run --filter @runlet/site build`."
        );
      }
      cpSync(SITE_DIST, options.dir, { recursive: true });
    }
  };
}
