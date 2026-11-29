import fs from "node:fs";
import path from "node:path";

import { defineConfig } from "drizzle-kit";

function getLocalD1DB() {
  try {
    const basePath = path.resolve(
      ".wrangler/state/v3/d1/miniflare-D1DatabaseObject"
    );
    const dbFile = fs
      .readdirSync(basePath, { encoding: "utf-8" })
      .filter((file) => file.endsWith(".sqlite") && file !== "metadata.sqlite")
      .map((file) => ({
        file,
        mtimeMs: fs.statSync(path.join(basePath, file)).mtimeMs
      }))
      .sort((a, b) => b.mtimeMs - a.mtimeMs)[0]?.file;

    if (!dbFile) {
      throw new Error(`D1 .sqlite file not found in ${basePath}`);
    }

    const url = path.join(basePath, dbFile);
    return url;
  } catch (err) {
    console.error(err);
    return null;
  }
}
export default defineConfig({
  dialect: "sqlite",
  schema: "./src/server/db/schema/index.ts",
  out: "./drizzle",
  ...(process.env.NODE_ENV === "production"
    ? {
        driver: "d1-http",
        dbCredentials: {
          accountId: process.env.CLOUDFLARE_ACCOUNT_ID,
          databaseId: process.env.DATABASE,
          token: process.env.CLOUDFLARE_D1_API_TOKEN
        }
      }
    : {
        dbCredentials: {
          url: getLocalD1DB()
        }
      })
});
