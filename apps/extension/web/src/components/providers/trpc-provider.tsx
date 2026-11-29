"use client";
import { trpc } from "@/lib/trpc";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { httpBatchLink, loggerLink } from "@trpc/client";
import { useState } from "react";
import superjson from "superjson";

export function TRPCProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: 1, // Reduce retry count
            refetchOnWindowFocus: false // Do not refetch when window regains focus
          }
        }
      })
  );

  const [trpcClient] = useState(() =>
    trpc.createClient({
      transformer: superjson,
      links: [
        loggerLink({
          enabled: (opts) =>
            opts.direction === "down" && opts.result instanceof Error
        }),
        httpBatchLink({
          url: "/api/trpc",
          fetch: (url, options) => {
            // Try to parse request path to determine if it is a long-running or payment operation
            let isLongOperation = false;
            let isPaymentOperation = false;
            try {
              if (options?.body) {
                const requestBody = JSON.parse(options.body as string);

                // Check batch requests
                if (Array.isArray(requestBody)) {
                  // Check if it contains payment-related operations
                  isPaymentOperation = requestBody.some((req) => {
                    const path = req?.json?.params?.path || "";
                    return (
                      path.includes("payment") ||
                      path.includes("subscription") ||
                      path.includes("billing") ||
                      path.includes("stripe")
                    );
                  });

                  // Check if it contains long-running operations
                  isLongOperation = requestBody.some((req) => {
                    const path = req?.json?.params?.path || "";
                    // More precisely match routes and operations
                    return (
                      path.includes("birefnet.processImage") || // Background removal
                      path.includes("birefnet.getJobStatus") ||
                      path.includes("trim.processImage") || // Crop image
                      path.includes("trim.checkStatus") ||
                      path.includes("trim.saveCoverageImage") ||
                      path.includes("trim.saveResizedImage") ||
                      path.includes("seo.generateAltTextWithDeepInfra")
                    ); // Generate alt text
                  });
                }
                // Check single request
                else {
                  const path = requestBody?.json?.params?.path || "";
                  // Check if it is a payment-related operation
                  isPaymentOperation =
                    path.includes("payment") ||
                    path.includes("subscription") ||
                    path.includes("billing") ||
                    path.includes("stripe");

                  // Check if it is a long-running operation - more precisely match routes and operations
                  isLongOperation =
                    path.includes("birefnet.processImage") || // Background removal
                    path.includes("birefnet.getJobStatus") ||
                    path.includes("trim.processImage") || // Crop image
                    path.includes("trim.checkStatus") ||
                    path.includes("trim.saveCoverageImage") ||
                    path.includes("trim.saveResizedImage") ||
                    path.includes("trim.checkFileExists") ||
                    path.includes("seo.generateAltTextWithDeepInfra") || // Generate alt text
                    path.includes("seo.updateCreditsAfterAltTextGeneration"); // Update credits after alt text generation
                }
              }
            } catch {}

            // Set different timeout durations based on operation type
            const timeoutDuration = isLongOperation ? 100_000_000 : 300_000; // Long operations: 10 minutes, regular: 30 seconds

            // For payment operations, do not set a timeout
            if (isPaymentOperation) {
              return fetch(url, {
                ...options
              });
            }

            // Add timeout handling (non-payment operations)
            const controller = new AbortController();
            const timeoutId = setTimeout(() => {
              controller.abort();
            }, timeoutDuration);

            return fetch(url, {
              ...options,
              signal: controller.signal
            })
              .then((response) => {
                clearTimeout(timeoutId);
                return response;
              })
              .catch((err) => {
                clearTimeout(timeoutId);
                throw err;
              });
          }
        })
      ]
    })
  );

  return (
    <trpc.Provider client={trpcClient} queryClient={queryClient}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </trpc.Provider>
  );
}
