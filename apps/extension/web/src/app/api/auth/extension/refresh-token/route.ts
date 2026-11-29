import {
  canRefreshToken,
  decodeJWTPayload,
  extractTokenFromCustomHeader,
  extractTokenFromHeader,
  generateExtensionToken,
  verifyExtensionToken
} from "@/lib/extensionAuth";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  try {
    // Extract token from custom header (preferred) or Authorization header (backward compatibility)
    const customHeader = request.headers.get("x-onpiste-auth-token");
    const authHeader = request.headers.get("authorization");
    const oldToken =
      extractTokenFromCustomHeader(customHeader) ||
      extractTokenFromHeader(authHeader);

    if (!oldToken) {
      return NextResponse.json(
        { success: false, error: "No authorization token provided" },
        { status: 401 }
      );
    }

    // Try to verify token first (for valid tokens)
    let payload = await verifyExtensionToken(oldToken);

    // If verification fails, check if token can be refreshed (expired but within grace period)
    if (!payload) {
      const canRefresh = await canRefreshToken(oldToken);
      if (!canRefresh) {
        return NextResponse.json(
          {
            success: false,
            error:
              "Token cannot be refreshed. It is either too expired or invalid."
          },
          { status: 401 }
        );
      }

      // Decode token without verification to get user info
      // Safe because canRefreshToken already validated signature and grace period
      payload = decodeJWTPayload(oldToken);
      if (!payload) {
        return NextResponse.json(
          { success: false, error: "Failed to decode token payload" },
          { status: 401 }
        );
      }
    }

    // Generate new token with user info from old token
    const newToken = await generateExtensionToken({
      userId: payload.userId,
      email: payload.email
    });

    return NextResponse.json({
      success: true,
      token: newToken,
      tokenExpiry: Date.now() + 30 * 24 * 60 * 60 * 1000 // 30 days from now
    });
  } catch (error) {
    console.error("Error refreshing extension token:", error);
    return NextResponse.json(
      { success: false, error: "Failed to refresh token" },
      { status: 500 }
    );
  }
}
