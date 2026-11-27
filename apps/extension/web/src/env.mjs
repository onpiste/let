import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

export const env = createEnv({
  /*
   * Serverside Environment variables, not available on the client.
   * Will throw if you access these variables on the client.
   */
  server: {
    AUTH_SECRET: z.string().min(1),
    AUTH_GOOGLE_ID: z.string(),
    AUTH_GOOGLE_SECRET: z.string(),
    CLOUDFLARE_GATEWAY_ACCOUNT_ID: z.string(),
    CLOUDFLARE_GATEWAY_API_KEY: z.string(),

    NODE_ENV: z.enum(["development", "test", "production"]),
    NEXTAUTH_URL: z.preprocess(
      // This makes Vercel deployments not fail if you don't set NEXTAUTH_URL
      // Since NextAuth.js automatically uses the VERCEL_URL if present.
      (str) => process.env.VERCEL_URL ?? str,
      // VERCEL_URL doesn't include `https` so it cant be validated as a URL
      process.env.VERCEL ? z.string().min(1) : z.string().url(),
    ),
    // Add `.min(1) on ID and SECRET if you want to make sure they're not empty
    // Legacy BASIC plan price IDs (kept for backward compatibility with existing subscriptions)
   
    PRO_MONTHLY_PRICE_ID: z.string(),
    PRO_YEARLY_PRICE_ID: z.string(),
    MAX_MONTHLY_PRICE_ID: z.string(),
    MAX_YEARLY_PRICE_ID: z.string(),
    FLEXCREDIT_BASIC_PRICE_ID: z.string(),
    FLEXCREDIT_PRO_PRICE_ID: z.string(),
    STRIPE_SECRET_KEY: z.string(),
    STRIPE_WEBHOOK_SECRET: z.string(),
    HOST_NAME: z.string(),
    // COVERAGE_LAMBDA_URL: z.string().url(),
    // SANITY_PROJECT_ID: z.string(), 
    // SANITY_DATASET: z.string(),
    // SANITY_API_VERSION: z.string().default("2023-05-03"),
  },
  /*
   * Environment variables available on the client (and server).
   *
   * You'll get type errors if these are not prefixed with NEXT_PUBLIC_.
   */
  client: {
    // NEXT_PUBLIC_CLIENTVAR: z.string().min(1),
    NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: z.string(),
    NEXT_PUBLIC_DOMAIN: z.string(),
    NEXT_PUBLIC_GOOGLE_CLIENT_ID: z.string(),
  },
  /*
   * Due to how Next.js bundles environment variables on Edge and Client,
   * we need to manually destructure them to make sure all are included in bundle.
   *
   * You'll get type errors if not all variables from `server` & `client` are included here.
   */
  runtimeEnv: {
    AUTH_SECRET: process.env.AUTH_SECRET,
    AUTH_GOOGLE_ID: process.env.AUTH_GOOGLE_ID,
    AUTH_GOOGLE_SECRET: process.env.AUTH_GOOGLE_SECRET,
    NODE_ENV: process.env.NODE_ENV,
    NEXTAUTH_SECRET: process.env.NEXTAUTH_SECRET,
    NEXTAUTH_URL: process.env.NEXTAUTH_URL,
    PRO_MONTHLY_PRICE_ID: process.env.PRO_MONTHLY_PRICE_ID,
    PRO_YEARLY_PRICE_ID: process.env.PRO_YEARLY_PRICE_ID,
    MAX_MONTHLY_PRICE_ID: process.env.MAX_MONTHLY_PRICE_ID,
    MAX_YEARLY_PRICE_ID: process.env.MAX_YEARLY_PRICE_ID,
    CLOUDFLARE_GATEWAY_ACCOUNT_ID: process.env.CLOUDFLARE_GATEWAY_ACCOUNT_ID,
    CLOUDFLARE_GATEWAY_API_KEY: process.env.CLOUDFLARE_GATEWAY_API_KEY,
    STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
    STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET,
    HOST_NAME: process.env.HOST_NAME,
    NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY,

    NEXT_PUBLIC_DOMAIN: process.env.NEXT_PUBLIC_DOMAIN,
    // COVERAGE_LAMBDA_URL: process.env.COVERAGE_LAMBDA_URL,
    NEXT_PUBLIC_GOOGLE_CLIENT_ID: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID,
    // SANITY_PROJECT_ID: process.env.SANITY_PROJECT_ID,
    // SANITY_DATASET: process.env.SANITY_DATASET,
    // SANITY_API_VERSION: process.env.SANITY_API_VERSION,
    NEXT_PUBLIC_SANITY_PROJECT_ID: process.env.NEXT_PUBLIC_SANITY_PROJECT_ID,
    NEXT_PUBLIC_SANITY_DATASET: process.env.NEXT_PUBLIC_SANITY_DATASET,
    FLEXCREDIT_BASIC_PRICE_ID: process.env.FLEXCREDIT_BASIC_PRICE_ID,
    FLEXCREDIT_PRO_PRICE_ID: process.env.FLEXCREDIT_PRO_PRICE_ID,
  },
});
