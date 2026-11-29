import { auth } from "@/server/auth";
import { type NextRequest, NextResponse } from "next/server";

import { createLogger } from "@cot/extension-logger";

const logger = createLogger("downloadImage:api");
/**
 * Image download proxy API
 * Used to solve cross-origin issues, proxy image fetching
 */
export async function GET(request: NextRequest) {
  try {
    // Verify if user is logged in
    const session = await auth();
    if (!session?.user) {
      logger.error("Unauthorized access attempt to downloadImage API");
      return new NextResponse("Unauthorized", { status: 401 });
    }

    // Get image URL and token from URL parameters
    const { searchParams } = new URL(request.url);
    const imageUrl = searchParams.get("url");
    const token = searchParams.get("token");
    const sizeOnly = searchParams.get("sizeOnly") === "true";

    // Validate parameters
    if (!imageUrl) {
      return new NextResponse("Missing URL parameter", { status: 400 });
    }

    // Simple token validation (can enhance security as needed)
    if (token !== "public") {
      return new NextResponse("Invalid token", { status: 401 });
    }

    // Parse requested URL
    const urlObj = new URL(imageUrl);
    const isCloudflareImage = urlObj.pathname.includes("/cdn-cgi/image/");
    const isSameDomain = urlObj.hostname === request.headers.get("host");

    // If it's a Cloudflare Image URL and from same domain, redirect to original image URL
    if (isCloudflareImage && isSameDomain) {
      // Extract original image path from URL and use optional chaining
      const originalPath = urlObj;
      if (originalPath) {
        // Redirect to original image URL
        return Response.redirect(originalPath, 307);
      }
    }

    // Get image, add necessary request headers
    const imageResponse = await fetch(imageUrl, {
      headers: {
        Accept: "image/webp,image/jpeg,image/png,image/*",
        "User-Agent": "Mozilla/5.0 (compatible; OnPisteBot/1.0)"
      }
    });

    if (!imageResponse.ok) {
      logger.error(
        `Failed to fetch image from ${imageUrl}: ${imageResponse.status}`
      );
      return new NextResponse(
        `Failed to fetch image: ${imageResponse.status}`,
        {
          status: imageResponse.status
        }
      );
    }

    // If only need to get size information
    if (sizeOnly) {
      const contentLength = imageResponse.headers.get("content-length");
      const size = contentLength ? Number.parseInt(contentLength, 10) : 0;
      logger.info(`Image size for ${imageUrl}: ${size} bytes`);
      return NextResponse.json({ size });
    }

    // Get image content
    const imageBuffer = await imageResponse.arrayBuffer();

    // Get original response's Content-Type
    const contentType =
      imageResponse.headers.get("content-type") || "image/jpeg";

    // Return image content
    return new NextResponse(imageBuffer, {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=86400"
      }
    });
  } catch (error) {
    logger.error(`Error in image proxy: ${error}`);
    return new NextResponse(`Internal Server Error: ${error}`, { status: 500 });
  }
}
