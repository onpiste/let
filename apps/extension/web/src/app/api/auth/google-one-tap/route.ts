import { getCloudflareEnv } from "@/server/cloudflare";
import { getRequestDB } from "@/server/db";
import { accounts, sessions, users } from "@/server/db/schema";
import { creditLogs, plans } from "@/server/db/schema/premium";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { createLogger } from "@cot/extension-logger";
import { PLAN_TYPES } from "@cot/extension-shared/lib/utils/planConfig";

const logger = createLogger("google-one-tap:api");
interface GoogleOneTapRequest {
  credential: string;
}

interface GoogleTokenPayload {
  email: string;
  name?: string;
  picture?: string;
  sub: string;
  aud: string;
  iss: string;
  exp: number;
  iat: number;
}

export async function POST(request: NextRequest) {
  try {
    const cloudflareEnv = await getCloudflareEnv();
    const db = await getRequestDB();
    const body = (await request.json()) as GoogleOneTapRequest;
    const { credential } = body;

    if (!credential) {
      return NextResponse.json(
        { error: "Missing credential" },
        { status: 400 }
      );
    }

    const tokenInfoResponse = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${credential}`
    );

    if (!tokenInfoResponse.ok) {
      return NextResponse.json({ error: "Invalid token" }, { status: 400 });
    }

    const payload = (await tokenInfoResponse.json()) as GoogleTokenPayload;

    // Verify audience (client ID)
    if (payload.aud !== cloudflareEnv.AUTH_GOOGLE_ID) {
      return NextResponse.json(
        { error: "Invalid token audience" },
        { status: 400 }
      );
    }

    if (!payload?.email || !payload.sub) {
      return NextResponse.json({ error: "Invalid token" }, { status: 400 });
    }

    const existingUser = await db
      .select()
      .from(users)
      .where(eq(users.email, payload.email));

    let user = existingUser[0];

    if (!user) {
      // Create new user - simulate NextAuth's DrizzleAdapter behavior
      const newUserId =
        globalThis.crypto?.randomUUID() ||
        `user_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;

      const freeResults = await db
        .select()
        .from(plans)
        .where(eq(plans.name, "FREE"));
      const freePlan = freeResults[0];
      const initialCredits = freePlan ? freePlan.monthlyCredits : 20;

      // Insert user
      await db.insert(users).values({
        id: newUserId,
        email: payload.email,
        name: payload.name || null,
        image: payload.picture || null,
        emailVerified: new Date(), // Google accounts are verified by default
        planType: PLAN_TYPES.FREE,
        monthlyCredits: initialCredits,
        usedCredits: 0
      });

      // Insert account association
      await db.insert(accounts).values({
        userId: newUserId,
        type: "oauth",
        provider: "google",
        providerAccountId: payload.sub,
        access_token: "", // One Tap doesn't provide access token
        token_type: "bearer",
        scope: "openid email profile"
      });

      // Insert credit log
      await db.insert(creditLogs).values({
        userId: newUserId,
        amount: initialCredits,
        balance: initialCredits,
        action: "INITIAL_CREDITS",
        description: "Initial credits for new user"
      });

      logger.info(`${newUserId} user-created ${payload.email}`);

      // Re-query user to get complete database record
      const newUserResult = await db
        .select()
        .from(users)
        .where(eq(users.id, newUserId));

      user = newUserResult[0];
    }

    // Ensure user exists
    if (!user) {
      return NextResponse.json(
        { error: "User creation failed" },
        { status: 500 }
      );
    }

    const sessionToken =
      globalThis.crypto?.randomUUID() ||
      `session_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
    const expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days

    await db.insert(sessions).values({
      sessionToken,
      userId: user.id,
      expires: expires
    });

    // Set NextAuth cookie
    const cookieStore = await cookies();

    // Dynamically set cookie name based on environment
    const isProduction = process.env.NODE_ENV === "production";
    const cookieName = isProduction
      ? "__Secure-authjs.session-token"
      : "authjs.session-token";

    cookieStore.set(cookieName, sessionToken, {
      expires,
      httpOnly: true,
      secure: isProduction, // Production uses HTTPS, development uses HTTP
      sameSite: "lax",
      path: "/"
    });

    return NextResponse.json({
      success: true,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        image: user.image
      }
    });
  } catch (error) {
    console.error("❌ [API] Google One Tap verification failed:", error);
    return NextResponse.json(
      {
        error: "Verification failed",
        details: error instanceof Error ? error.message : "Unknown error"
      },
      { status: 500 }
    );
  }
}
