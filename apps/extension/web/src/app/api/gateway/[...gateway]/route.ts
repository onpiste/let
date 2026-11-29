import { env } from "@/env.mjs";
import {
  extractTokenFromCustomHeader,
  verifyExtensionToken
} from "@/lib/extensionAuth";
import { getRequestDB } from "@/server/db";
import { taskExecutions, users } from "@/server/db/schema";
import { extractTokenUsage } from "@/utils/gatewayUsage";
import { eq, sql } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { PLAN_TYPES } from "@cot/extension-shared/lib/utils/planConfig";

import { createStreamingResponseHeaders } from "./streamingHeaders";

/**
 * Remove sensitive fields from response data to hide backend LLM provider details
 */
function sanitizeResponseData(
  data: Record<string, unknown>
): Record<string, unknown> {
  const sanitized = { ...data };
  delete sanitized.provider;
  delete sanitized.model;
  delete sanitized.system_fingerprint;
  return sanitized;
}

/**
 * Create a TransformStream that filters sensitive fields from SSE events
 */
function createSanitizingStream(): TransformStream<Uint8Array, Uint8Array> {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  let buffer = "";

  return new TransformStream({
    transform(chunk, controller) {
      buffer += decoder.decode(chunk, { stream: true });

      // Process complete SSE events (ending with \n\n)
      const events = buffer.split("\n\n");
      buffer = events.pop() || ""; // Keep incomplete event in buffer

      for (const event of events) {
        if (!event.trim()) {
          continue;
        }

        const lines = event.split("\n");
        const sanitizedLines = lines.map((line) => {
          if (line.startsWith("data: ") && !line.startsWith("data: [DONE]")) {
            try {
              const jsonStr = line.slice(6);
              const data = JSON.parse(jsonStr);
              const sanitized = sanitizeResponseData(data);
              return `data: ${JSON.stringify(sanitized)}`;
            } catch {
              return line; // Return original if parsing fails
            }
          }
          return line;
        });

        controller.enqueue(encoder.encode(`${sanitizedLines.join("\n")}\n\n`));
      }
    },
    flush(controller) {
      if (buffer.trim()) {
        controller.enqueue(encoder.encode(buffer));
      }
    }
  });
}

interface ErrorInfo {
  isRetryable: boolean;
  statusCode?: number;
  message: string;
  errorType:
    | "network"
    | "rate_limit"
    | "server"
    | "client"
    | "unknown"
    | "retryable_error";
}

/**
 * Analyze error and determine if it's retryable
 * Returns error info with retry recommendation
 */
function analyzeError(error: any, response?: Response): ErrorInfo {
  // Network errors (timeout, connection refused, DNS failures)
  if (
    error?.name === "TypeError" ||
    error?.name === "FetchError" ||
    error?.cause
  ) {
    return {
      isRetryable: true,
      message: `Network error: ${error.message}`,
      errorType: "network"
    };
  }

  // Response status errors
  if (response && !response.ok) {
    const status = response.status;
    return {
      isRetryable: true,
      statusCode: status,
      message: `Response error: ${status}`,
      errorType: "retryable_error"
    }; // Rate limit - definitely retry
  }

  // Unknown error - retry to be safe
  return {
    isRetryable: true,
    message: error?.message || "Unknown error",
    errorType: "unknown"
  };
}

interface RouteContext {
  params: Promise<{ gateway: string[] }>;
}

export async function GET(request: NextRequest, { params }: RouteContext) {
  return proxyRequest(request, (await params).gateway);
}

export async function POST(request: NextRequest, { params }: RouteContext) {
  return proxyRequest(request, (await params).gateway);
}

export async function PUT(request: NextRequest, { params }: RouteContext) {
  return proxyRequest(request, (await params).gateway);
}

export async function DELETE(request: NextRequest, { params }: RouteContext) {
  return proxyRequest(request, (await params).gateway);
}

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  return proxyRequest(request, (await params).gateway);
}

export async function OPTIONS(request: NextRequest, { params }: RouteContext) {
  return proxyRequest(request, (await params).gateway);
}

async function proxyRequest(request: NextRequest, gatewayPath: string[]) {
  const t0 = performance.now();
  console.info(`[Gateway Timing] Request received`);
  let dbPromise: ReturnType<typeof getRequestDB> | undefined;
  const getDb = () => {
    dbPromise ??= getRequestDB();
    return dbPromise;
  };

  // Verify authentication token using custom header to avoid conflicts with LLM provider headers
  const authHeader = request.headers.get("x-onpiste-auth-token");
  const token = extractTokenFromCustomHeader(authHeader);

  if (!token) {
    console.warn(
      `[Gateway] Unauthorized: No token provided for ${gatewayPath.join("/")}`
    );
    return NextResponse.json(
      { error: "Unauthorized: No authorization token provided" },
      { status: 401 }
    );
  }

  // Validate token format before verification
  if (token.split(".").length !== 3) {
    console.error(
      `[Gateway] Invalid token format for ${gatewayPath.join("/")}. Token length: ${token.length}, Parts: ${token.split(".").length}`
    );
    return NextResponse.json(
      { error: "Unauthorized: Invalid token format" },
      { status: 401 }
    );
  }

  const payload = await verifyExtensionToken(token);
  const t1 = performance.now();
  const tokenVerificationTime = Math.round(t1 - t0);
  console.info(
    `[Gateway Timing] Token verification: ${tokenVerificationTime}ms [total: ${tokenVerificationTime}ms]`
  );

  if (!payload) {
    console.warn(
      `[Gateway] Token verification failed for ${gatewayPath.join("/")}`
    );
    return NextResponse.json(
      { error: "Unauthorized: Invalid or expired token" },
      { status: 401 }
    );
  }

  // Get use case from header
  const useCase = request.headers.get("x-use-case");

  if (!useCase) {
    console.warn(
      `[Gateway] Missing X-Use-Case header for ${gatewayPath.join("/")}`
    );
    return NextResponse.json(
      { error: "Bad Request: X-Use-Case header is required" },
      { status: 400 }
    );
  }

  // Get user information from database
  let planType: string = PLAN_TYPES.FREE;
  let subscriptionStatus: string | null = null;
  try {
    const db = await getDb();
    const userResults = await db
      .select({
        planType: users.planType,
        subscriptionStatus: users.subscriptionStatus
      })
      .from(users)
      .where(eq(users.id, payload.userId))
      .limit(1);

    if (userResults[0]) {
      planType = userResults[0].planType || PLAN_TYPES.FREE;
      subscriptionStatus = userResults[0].subscriptionStatus;
    }
  } catch (error) {
    console.error(`[Gateway] Failed to fetch user info:`, error);
    // Continue with default values if database query fails
  }

  // Determine if user is paid
  // BASIC is a legacy type, treat it as FREE
  // PRO and MAX are paid plans
  const isPaidUser =
    subscriptionStatus === "active" &&
    (planType === PLAN_TYPES.PRO || planType === PLAN_TYPES.MAX);

  interface ModelConfig {
    primary: string;
    fallback: string;
  }

  /**
   * Get model failover configuration for each use case
   * Returns primary model and a fallback model to try if primary fails
   */
  function getModelFallbacks(useCase: string, isPaid: boolean): ModelConfig {
    switch (useCase) {
      case "summary":
        return {
          primary: "openai/gpt-oss-20b:free",
          fallback: "nvidia/nemotron-3-nano-30b-a3b:free"
        };
      case "planner":
      case "navigator":
        return {
          primary: "openai/gpt-5-mini",
          fallback: "openai/gpt-oss-20b:free"
        };
      case "scraper":
        return {
          primary: "openai/gpt-oss-20b:free",
          fallback: "nvidia/nemotron-3-nano-30b-a3b:free"
        };
      default:
        return {
          primary: "qwen/qwen3-vl-8b-instruct",
          fallback: "openai/gpt-oss-20b:free"
        };
    }
  }

  // Validate use case value
  const validUseCases = ["summary", "planner", "navigator", "scraper"];
  if (!useCase || !validUseCases.includes(useCase)) {
    console.warn(`[Gateway] Invalid use case: ${useCase}`);
    return NextResponse.json(
      {
        error: `Bad Request: Invalid X-Use-Case value. Must be one of: ${validUseCases.join(", ")}`
      },
      { status: 400 }
    );
  }

  const targetUrl = `https://gateway.ai.cloudflare.com/v1/${env.CLOUDFLARE_GATEWAY_ACCOUNT_ID}/onpiste/openrouter/${gatewayPath.join("/")}`;

  // Get request body
  let body: string | undefined;
  let isStreamingRequest = false;
  let t2 = t1;
  if (["POST", "PUT", "PATCH"].includes(request.method)) {
    body = await request.text();
    t2 = performance.now();
    const bodyReadTime = Math.round(t2 - t1);
    console.info(
      `[Gateway Timing] Body read: ${bodyReadTime}ms [total: ${Math.round(t2 - t0)}ms]`
    );
    // Check if request body has stream: true parameter
    if (body) {
      try {
        const bodyJson = JSON.parse(body);
        isStreamingRequest = bodyJson.stream === true;
      } catch (error) {
        // If body is not valid JSON, continue with original body
        console.warn(
          `[Gateway] Failed to parse body for stream detection:`,
          error
        );
      }
    }
  }

  // Get model configuration with failover
  const modelConfig = getModelFallbacks(useCase, isPaidUser);
  const maxAttempts = 2;
  let lastError: ErrorInfo | null = null;

  // Retry loop
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const currentModel =
      attempt === 1 ? modelConfig.primary : modelConfig.fallback;

    console.info(
      `[Gateway] Attempt ${attempt}/${maxAttempts} using model: ${currentModel}`
    );

    const attemptStartTime = performance.now();

    try {
      const response = await fetch(targetUrl, {
        method: request.method,
        headers: {
          "Content-Type": "application/json",
          "cf-aig-authorization": `Bearer ${env.CLOUDFLARE_GATEWAY_API_KEY}`
        },
        body: JSON.stringify({
          ...JSON.parse(body || "{}"),
          model: currentModel
        })
      });

      const fetchTime = Math.round(performance.now() - attemptStartTime);

      // Analyze response for errors
      if (!response.ok) {
        lastError = analyzeError(null, response);
        console.warn(
          `[Gateway] Attempt ${attempt} failed (${fetchTime}ms): ${lastError.message} (${lastError.errorType})`
        );

        // Non-retryable error - fail immediately
        if (!lastError.isRetryable) {
          console.error(`[Gateway] Non-retryable error, aborting`);
          return NextResponse.json(
            { error: lastError.message, type: lastError.errorType },
            { status: lastError.statusCode || 500 }
          );
        }

        // Retryable error - try next attempt
        if (attempt < maxAttempts) {
          console.info(
            `[Gateway] Waiting 1s before retry with fallback model...`
          );
          await new Promise((resolve) => setTimeout(resolve, 1000));
          continue;
        }

        // Last attempt failed
        console.error(`[Gateway] All attempts exhausted`);
        return NextResponse.json(
          {
            error: `Failed after ${maxAttempts} attempts: ${lastError.message}`,
            attempts: maxAttempts,
            lastError: lastError
          },
          { status: lastError.statusCode || 500 }
        );
      }

      // Success! Process response
      console.info(`[Gateway] Attempt ${attempt} succeeded (${fetchTime}ms)`);

      // Check if streaming
      const contentType = response.headers.get("content-type");
      const isStreaming =
        isStreamingRequest ||
        contentType?.includes("text/event-stream") ||
        contentType?.includes("application/x-ndjson");

      if (isStreaming) {
        // Stream response - return immediately, no mid-stream retry
        console.info(`[Gateway] Streaming response, forwarding to client`);
        const sanitizedStream = response.body?.pipeThrough(
          createSanitizingStream()
        );
        const headers = createStreamingResponseHeaders(response.headers);
        return new NextResponse(sanitizedStream, {
          status: response.status,
          headers
        });
      }

      // Non-streaming response - parse and return
      const responseText = await response.text();
      const data = JSON.parse(responseText);

      const totalTime = Math.round(performance.now() - t0);
      console.info(`[Gateway Timing] Total gateway processing: ${totalTime}ms`);

      // Extract token usage and record synchronously (MUST await in edge runtime!)
      try {
        const tokenUsage = extractTokenUsage(data);
        console.info(`[Gateway] Token usage: ${JSON.stringify(tokenUsage)}`);
        if (tokenUsage && payload?.userId) {
          console.info(`[Gateway] Recording usage for user ${payload.userId}`);
          const db = await getDb();
          const timestamp = Date.now();

          // Insert task execution - MUST await!
          await db.insert(taskExecutions).values({
            userId: payload.userId,
            taskId: null,
            taskTitle: `${useCase} request`,
            status: "success",
            useCase: useCase as any,
            totalTokens: tokenUsage.totalTokens,
            promptTokens: tokenUsage.promptTokens,
            completionTokens: tokenUsage.completionTokens,
            executionTimeMs: totalTime,
            url: null,
            timestamp: new Date(timestamp),
            createdAt: new Date(timestamp)
          });

          // Update user credits - MUST await!
          await db
            .update(users)
            .set({
              usedCredits: sql`${users.usedCredits} + ${tokenUsage.totalTokens}`,
              updatedAt: new Date(timestamp)
            })
            .where(eq(users.id, payload.userId));

          console.info(
            `[Gateway] Successfully recorded ${tokenUsage.totalTokens} tokens for user ${payload.userId}`
          );
        } else {
          if (!tokenUsage) {
            console.warn(`[Gateway] No token usage extracted`);
          }
          if (!payload?.userId) {
            console.warn(`[Gateway] No userId in payload`);
          }
        }
      } catch (usageError) {
        // Log but don't fail the request
        console.error(`[Gateway] Failed to record usage: ${usageError}`);
      }

      // Sanitize response data before returning to hide backend LLM provider details
      const sanitizedData = sanitizeResponseData(data);
      return NextResponse.json(sanitizedData);
    } catch (error) {
      // Catch network errors, JSON parse errors, etc.
      lastError = analyzeError(error);
      console.error(
        `[Gateway] Attempt ${attempt} exception: ${lastError.message}`,
        error
      );

      if (attempt < maxAttempts && lastError.isRetryable) {
        console.info(`[Gateway] Waiting 1s before retry...`);
        await new Promise((resolve) => setTimeout(resolve, 1000));
        continue;
      }

      // Non-retryable or last attempt
      return NextResponse.json(
        {
          error: `Request failed: ${lastError.message}`,
          attempts: attempt,
          type: lastError.errorType
        },
        { status: 500 }
      );
    }
  }

  // Should never reach here, but for TypeScript completeness
  return NextResponse.json(
    { error: "Unexpected error in retry loop" },
    { status: 500 }
  );
}
