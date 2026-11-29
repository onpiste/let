import { env } from "@/env.mjs";
import { decodeJwt, jwtVerify, SignJWT } from "jose";

const JWT_SECRET = new TextEncoder().encode(env.AUTH_SECRET);
const TOKEN_EXPIRY_DAYS = 30;
const REFRESH_GRACE_PERIOD_DAYS = 7;

interface ExtensionJWTPayload {
  userId: string;
  email: string;
  iat: number;
  exp: number;
}

/**
 * Generate a JWT token for Chrome extension authentication
 */
export async function generateExtensionToken(payload: {
  userId: string;
  email: string;
}): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const expiry = now + TOKEN_EXPIRY_DAYS * 24 * 60 * 60;

  const token = await new SignJWT({
    userId: payload.userId,
    email: payload.email
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt(now)
    .setExpirationTime(expiry)
    .sign(JWT_SECRET);

  return token;
}

/**
 * Verify and decode a JWT token from the extension
 */
export async function verifyExtensionToken(
  token: string
): Promise<ExtensionJWTPayload | null> {
  try {
    // Validate token format before attempting verification
    // JWT should have 3 parts separated by dots
    if (!token || typeof token !== "string") {
      console.error(
        "Token verification failed: Invalid token type or empty token"
      );
      return null;
    }

    const parts = token.split(".");
    if (parts.length !== 3) {
      console.error(
        `Token verification failed: Invalid JWT format. Expected 3 parts, got ${parts.length}`
      );
      return null;
    }

    // Check that all parts are non-empty
    if (!parts[0] || !parts[1] || !parts[2]) {
      console.error("Token verification failed: Empty JWT parts");
      return null;
    }

    const { payload } = await jwtVerify(token, JWT_SECRET, {
      algorithms: ["HS256"]
    });

    return payload as unknown as ExtensionJWTPayload;
  } catch (error) {
    // Only log non-format errors to avoid noise
    if (error instanceof Error && error.name !== "JWSInvalid") {
      console.error("Token verification failed:", error);
    }
    return null;
  }
}

/**
 * Check if a token is valid for refresh (expired but within grace period)
 */
export async function canRefreshToken(token: string): Promise<boolean> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET, {
      algorithms: ["HS256"],
      clockTolerance: REFRESH_GRACE_PERIOD_DAYS * 24 * 60 * 60
    });

    const now = Math.floor(Date.now() / 1000);
    const exp = payload.exp as number;

    // Token is expired but within grace period
    return exp < now && exp > now - REFRESH_GRACE_PERIOD_DAYS * 24 * 60 * 60;
  } catch (error: any) {
    console.error(`Error checking if token can be refreshed: ${error}`);
    return false;
  }
}

/**
 * Validate extension origin for security
 */
function _validateExtensionOrigin(origin: string | null): boolean {
  if (!origin) {
    return false;
  }

  // Allow chrome-extension:// protocol
  if (origin.startsWith("chrome-extension://")) {
    return true;
  }

  // Allow specific extension IDs if configured
  const allowedExtensions = process.env.ALLOWED_EXTENSION_IDS?.split(",") || [];
  return allowedExtensions.some((id) => origin.includes(id.trim()));
}

/**
 * Extract token from Authorization header
 */
export function extractTokenFromHeader(
  authHeader: string | null
): string | null {
  if (!authHeader?.startsWith("Bearer ")) {
    return null;
  }
  const token = authHeader.substring(7).trim();
  // Return null for empty tokens
  return token || null;
}

/**
 * Extract token from X-Onpiste-Auth-Token custom header
 * Used for gateway authentication to avoid conflicts with LLM provider headers
 */
export function extractTokenFromCustomHeader(
  customHeader: string | null
): string | null {
  if (!customHeader?.startsWith("Bearer ")) {
    return null;
  }
  const token = customHeader.substring(7).trim();
  // Return null for empty tokens
  return token || null;
}

/**
 * Decode JWT payload without verification (for expired tokens within grace period)
 * This is safe because we only use it after canRefreshToken validation
 * Uses jose library's decodeJwt which is the standard approach
 */
export function decodeJWTPayload(token: string): ExtensionJWTPayload | null {
  try {
    // Use jose's decodeJwt for standard, secure decoding without verification
    // This is safer than manual base64url decoding as it handles edge cases
    const payload = decodeJwt(token) as unknown as ExtensionJWTPayload;

    if (!payload.userId || !payload.email) {
      return null;
    }

    return payload;
  } catch (error) {
    console.error("Error decoding JWT payload:", error);
    return null;
  }
}
