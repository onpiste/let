import { createTRPCProxyClient, httpBatchLink } from "@trpc/client";
import superjson from "superjson";
import { API_URL } from "../constants";

/**
 * Create a tRPC client instance
 * Used for communication between the Chrome extension and the web API
 */
export function createTRPCClient(apiUrl: string, token?: string) {
  return createTRPCProxyClient<any>({
    transformer: superjson,
    links: [
      httpBatchLink({
        url: `${apiUrl}/api/trpc`,
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
        // Add timeout configuration
        fetch: (input: RequestInfo | URL, init?: RequestInit) => {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => {
            controller.abort();
          }, 10000); // 10-second timeout

          return fetch(input, {
            ...init,
            signal: controller.signal,
          }).finally(() => {
            clearTimeout(timeoutId);
          });
        },
      }),
    ],
  });
}

/**
 * Default tRPC client instance
 * Token must be set at runtime
 */
export let trpcClient: ReturnType<typeof createTRPCClient> | null = null;

/**
 * Initialize the tRPC client
 */
export function initializeTRPCClient(apiUrl: string, token?: string) {
  trpcClient = createTRPCClient(apiUrl, token);
  return trpcClient;
}

/**
 * Update the authentication token for the tRPC client
 */
export function updateTRPCToken(token: string) {
  if (trpcClient) {
    // Recreate the client to update headers
    const apiUrl = API_URL || "";
    trpcClient = createTRPCClient(apiUrl, token);
  }
}
