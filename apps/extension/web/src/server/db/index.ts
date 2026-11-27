import { drizzle } from "drizzle-orm/d1";
import { getCloudflareEnv } from "../cloudflare";

import * as schema from "./schema";

const createDB = (ctxDb: D1Database) => drizzle(ctxDb, { schema, logger: false });

export const getDB = (ctxDb: D1Database) => createDB(ctxDb);

export async function getRequestDB() {
  const env = await getCloudflareEnv();
  return createDB(env.DATABASE);
}

export type DB = ReturnType<typeof createDB>;
