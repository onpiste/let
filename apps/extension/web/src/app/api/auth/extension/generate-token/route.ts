import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { generateExtensionToken } from "@/lib/extensionAuth";
import { auth } from "@/server/auth";

export async function POST(request: NextRequest) {
  try {
    // Get the session to verify user is authenticated
    const session = await auth();

    if (!session?.user?.id || !session?.user?.email) {
      return NextResponse.json(
        { success: false, error: "User not authenticated" },
        { status: 401 },
      );
    }
    // Generate extension JWT token
    const extensionToken = await generateExtensionToken({
      userId: session.user.id,
      email: session.user.email,
    });
    return NextResponse.json({
      success: true,
      token: extensionToken,
      tokenExpiry: Date.now() + 30 * 24 * 60 * 60 * 1000, // 30 days from now
    });
  } catch (error) {
    console.error("Error generating extension token:", error);
    return NextResponse.json(
      { success: false, error: "Failed to generate token" },
      { status: 500 },
    );
  }
}
