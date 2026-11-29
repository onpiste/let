import { verifyExtensionToken } from "@/lib/extensionAuth";
import { getRequestDB } from "@/server/db";
import { users } from "@/server/db/schema";
import { eq } from "drizzle-orm";
import { type NextRequest, NextResponse } from "next/server";

import { createLogger } from "@cot/extension-logger";

const logger = createLogger("usage-stats:api");
interface UsageStatsResponse {
  monthlyTokens: number;
}

export async function GET(req: NextRequest) {
  try {
    const db = await getRequestDB();
    const authHeader = req.headers.get("authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return NextResponse.json(
        { error: "Missing or invalid authorization header" },
        { status: 401 }
      );
    }

    const token = authHeader.slice(7);

    // Verify extension token and get user info
    const extensionUser = await verifyExtensionToken(token);
    if (!extensionUser) {
      return NextResponse.json(
        { error: "Invalid or expired token" },
        { status: 401 }
      );
    }

    const userId = extensionUser.userId;

    // Get user data for monthly usage
    const userData = await db
      .select({
        usedCredits: users.usedCredits,
        monthlyCredits: users.monthlyCredits
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    const user = userData[0];
    const monthlyTokens = user?.usedCredits || 0;

    const response: UsageStatsResponse = {
      monthlyTokens
    };

    logger.info(`Usage stats for user ${userId}: ${JSON.stringify(response)}`);

    return NextResponse.json(response);
  } catch (error) {
    logger.error(
      `Error in usage stats API: ${error instanceof Error ? error.message : String(error)}`
    );
    return NextResponse.json(
      {
        error: "Internal server error",
        message: error instanceof Error ? error.message : String(error)
      },
      { status: 500 }
    );
  }
}
