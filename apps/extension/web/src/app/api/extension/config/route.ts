import { verifyExtensionToken } from "@/lib/extensionAuth";
import { getRequestDB } from "@/server/db";
import { users } from "@/server/db/schema";
import { eq } from "drizzle-orm";
import { type NextRequest, NextResponse } from "next/server";

import { createLogger } from "@cot/extension-logger";

const logger = createLogger("extension-config:api");

const MAX_CONFIG_BYTES = 500_000;

interface ConfigPayload {
  config: unknown;
}

function isConfigPayload(value: unknown): value is ConfigPayload {
  return typeof value === "object" && value !== null && "config" in value;
}

function normalizeConfig(config: unknown): string {
  return JSON.stringify(config);
}

async function authenticateExtensionUser(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return {
      error: NextResponse.json(
        { error: "Missing or invalid authorization header" },
        { status: 401 }
      )
    };
  }

  const token = authHeader.slice(7);
  const extensionUser = await verifyExtensionToken(token);

  if (!extensionUser) {
    return {
      error: NextResponse.json(
        { error: "Invalid or expired token" },
        { status: 401 }
      )
    };
  }

  return { extensionUser };
}

export async function GET(req: NextRequest) {
  try {
    const db = await getRequestDB();
    const auth = await authenticateExtensionUser(req);
    if ("error" in auth) {
      return auth.error;
    }

    const userId = auth.extensionUser.userId;
    const rows = await db
      .select({ extensionConfig: users.extensionConfig })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    const rawConfig = rows[0]?.extensionConfig;
    const config = rawConfig ? JSON.parse(rawConfig) : null;

    return NextResponse.json({ success: true, config });
  } catch (error) {
    logger.error(
      `Error in extension config GET API: ${error instanceof Error ? error.message : String(error)}`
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

export async function POST(req: NextRequest) {
  try {
    const db = await getRequestDB();
    const auth = await authenticateExtensionUser(req);
    if ("error" in auth) {
      return auth.error;
    }

    const payload = await req.json();
    if (!isConfigPayload(payload)) {
      return NextResponse.json(
        { error: "Invalid payload: missing config field" },
        { status: 400 }
      );
    }

    const configJson = normalizeConfig(payload.config);
    if (new TextEncoder().encode(configJson).length > MAX_CONFIG_BYTES) {
      return NextResponse.json(
        { error: "Config payload too large" },
        { status: 413 }
      );
    }

    const timestamp = new Date();

    await db
      .update(users)
      .set({
        extensionConfig: configJson,
        updatedAt: timestamp
      })
      .where(eq(users.id, auth.extensionUser.userId));

    return NextResponse.json({ success: true });
  } catch (error) {
    logger.error(
      `Error in extension config POST API: ${error instanceof Error ? error.message : String(error)}`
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
