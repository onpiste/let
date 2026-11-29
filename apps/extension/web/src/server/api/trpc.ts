import { verifyExtensionToken } from "@/lib/extensionAuth";
import { initTRPC, TRPCError } from "@trpc/server";
import type { NextRequest } from "next/server";
import superjson from "superjson";

import { auth } from "../auth";
import { getCloudflareEnv } from "../cloudflare";
import { getDB } from "../db";

interface CreateContextOptions {
  req?: Request;
  res?: Response;
}

export const createContext = async (opts: CreateContextOptions) => {
  const env = await getCloudflareEnv();

  return {
    env,
    db: getDB(env.DATABASE),
    req: opts.req,
    res: opts.res
  };
};

const t = initTRPC.context<typeof createContext>().create({
  transformer: superjson
});

export const createTRPCRouter = t.router;
export const publicProcedure = t.procedure;

/**
 * Reusable middleware that enforces users are logged in before running the
 * procedure.
 */
const enforceUserIsAuthed = t.middleware(async ({ ctx, next }) => {
  const session = await auth();
  if (!session?.user) {
    throw new TRPCError({ code: "UNAUTHORIZED" });
  }
  return next({
    ctx: {
      ...ctx,
      session
    }
  });
});

/**
 * Middleware for extension token authentication
 */
const enforceExtensionToken = t.middleware(async ({ ctx, next }) => {
  const req = ctx.req as NextRequest;
  const authHeader = req?.headers.get("authorization");

  if (!authHeader) {
    throw new TRPCError({
      code: "UNAUTHORIZED",
      message: "No authorization header"
    });
  }

  const token = authHeader.replace("Bearer ", "");
  const payload = await verifyExtensionToken(token);

  if (!payload) {
    throw new TRPCError({
      code: "UNAUTHORIZED",
      message: "Invalid extension token"
    });
  }

  return next({
    ctx: {
      ...ctx,
      extensionUser: payload
    }
  });
});

/**
 * Protected (authenticated) procedure
 *
 * If you want a query or mutation to ONLY be accessible to logged in users, use
 * this. It verifies the session is valid and guarantees `ctx.session.user` is
 * not null.
 *
 * @see https://trpc.io/docs/procedures
 */
export const protectedProcedure = t.procedure.use(enforceUserIsAuthed);

/**
 * Extension token protected procedure
 *
 * For extension-specific endpoints that use JWT tokens instead of sessions
 */
export const extensionProcedure = t.procedure.use(enforceExtensionToken);
