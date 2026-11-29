import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { eq } from "drizzle-orm";
import NextAuth from "next-auth";
import Google from "next-auth/providers/google";

import { createLogger } from "@cot/extension-logger";
import { PLAN_TYPES } from "@cot/extension-shared/lib/utils/planConfig";

import { getCloudflareEnv } from "./cloudflare";
import { getDB } from "./db";
import { users } from "./db/schema";
import { creditLogs, plans } from "./db/schema/premium";

const logger = createLogger("auth:nextauth");
const REDACTED_LOG_VALUE = "[REDACTED]";

function toError(error: unknown): Error {
  if (error instanceof Error) {
    return error;
  }

  if (typeof error === "string") {
    return new Error(error);
  }

  try {
    return new Error(JSON.stringify(error));
  } catch {
    return new Error(String(error));
  }
}

function shouldRedactAuthLogField(path: string[]): boolean {
  const key = path.at(-1)?.toLowerCase();
  if (!key) {
    return false;
  }

  if (key === "clientsecret" || key === "payload") {
    return true;
  }

  if (key === "value" && path.includes("cookies")) {
    return true;
  }

  return /(token|secret|password|authorization|verifier)/i.test(key);
}

function sanitizeAuthLogValue(
  value: unknown,
  path: string[] = [],
  seen = new WeakSet<object>()
): unknown {
  if (shouldRedactAuthLogField(path)) {
    return REDACTED_LOG_VALUE;
  }

  if (value instanceof URL) {
    return value.toString();
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeAuthLogValue(item, path, seen));
  }

  if (value && typeof value === "object") {
    if (seen.has(value)) {
      return "[Circular]";
    }

    seen.add(value);

    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        sanitizeAuthLogValue(item, [...path, key], seen)
      ])
    );
  }

  return value;
}

function serializeErrorDetails(error: Error): Record<string, unknown> {
  const details: Record<string, unknown> = {
    name: error.name,
    message: error.message
  };

  if (error.stack) {
    details.stack = error.stack;
  }

  if (error.cause !== undefined) {
    details.cause =
      error.cause instanceof Error
        ? serializeErrorDetails(error.cause)
        : typeof error.cause === "object" && error.cause !== null
          ? Object.fromEntries(
              Object.entries(error.cause).map(([key, value]) => [
                key,
                value instanceof Error ? serializeErrorDetails(value) : value
              ])
            )
          : error.cause;
  }

  return details;
}

const authJsLogger = {
  error(error: Error) {
    logger.error(
      "Auth.js error",
      sanitizeAuthLogValue(serializeErrorDetails(error))
    );
  },
  warn(code: string) {
    logger.warn("Auth.js warning", { code });
  },
  debug(message: string, metadata?: unknown) {
    logger.debug(`Auth.js debug: ${message}`, sanitizeAuthLogValue(metadata));
  }
};

export const {
  handlers: { GET, POST },
  auth
} = NextAuth(async (request) => {
  try {
    const cloudflareEnv = await getCloudflareEnv();
    const db = getDB(cloudflareEnv.DATABASE);

    return {
      trustHost: true,
      secret: cloudflareEnv.AUTH_SECRET,
      logger: authJsLogger,
      pages: {
        signIn: "/login"
      },
      session: {
        strategy: "jwt" // Use JWT strategy instead of database sessions
      },
      callbacks: {
        jwt({ token, user }) {
          if (user) {
            token.id = user.id;
          }
          return token;
        },
        session({ session, token }) {
          if (session.user) {
            session.user.id = token.id as string;
            // session.user.role = token.role; <-- put other properties on the session here
          }
          return session;
        },
        redirect({ url, baseUrl }) {
          // Always redirect to dashboard page after sign in
          if (url.startsWith(baseUrl)) {
            return `${baseUrl}/dashboard`;
          }
          // If it's an absolute URL that doesn't start with the base URL,
          // NextAuth will check if the URL is allowed by default
          return url;
        }
      },
      events: {
        async createUser({ user }) {
          if (!user.email || !user.id) {
            return;
          }

          logger.info(`${user.id} user-created ${user.email}`);

          try {
            const freeResults = await db
              .select()
              .from(plans)
              .where(eq(plans.name, "FREE"));
            const freePlan = freeResults[0];
            const initialCredits = freePlan ? freePlan.monthlyCredits : 20; // Default value is 20

            await db.insert(creditLogs).values({
              userId: user.id,
              amount: initialCredits,
              balance: initialCredits,
              action: "INITIAL_CREDITS",
              description: "Initial credits for new user"
            });

            await db
              .update(users)
              .set({
                planType: PLAN_TYPES.FREE,
                monthlyCredits: initialCredits,
                usedCredits: 0 // Initialize used credits to 0
              })
              .where(eq(users.id, user.id));
          } catch (error) {
            logger.error(`Error creating user: ${error}`);
          }
        }
      },
      adapter: DrizzleAdapter(db),
      providers: [
        Google({
          clientId: cloudflareEnv.AUTH_GOOGLE_ID,
          clientSecret: cloudflareEnv.AUTH_GOOGLE_SECRET
        })
      ]
    };
  } catch (error) {
    const normalizedError = toError(error);

    logger.error("Failed to initialize NextAuth config", {
      method: request?.method,
      url: request?.url,
      error: sanitizeAuthLogValue(serializeErrorDetails(normalizedError))
    });

    throw error;
  }
});
