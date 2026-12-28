import { resolve } from "node:path";

import { defineConfig } from "vitest/config";

import { runletUrl } from "@runlet/extension-vite-config/lib/env.mjs";

export default defineConfig({
  // Same alias as vite.config.ts, so tests import modules the way the
  // service worker does.
  // Workspace packages resolve to their sources, so tests need no build
  // (their package.json `main` is the prebuilt dist/).
  resolve: {
    alias: [
      { find: "@src", replacement: resolve(__dirname, "src") },
      {
        find: /^@runlet\/extension-storage$/,
        replacement: resolve(__dirname, "../packages/storage/lib/index.ts")
      },
      {
        find: /^@runlet\/extension-shared$/,
        replacement: resolve(__dirname, "../packages/shared/index.ts")
      },
      {
        find: /^@runlet\/extension-i18n$/,
        replacement: resolve(__dirname, "../packages/i18n/index.ts")
      }
    ]
  },
  define: { __RUNLET_URL__: JSON.stringify(runletUrl) },
  test: {
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "json"],
      reportOnFailure: true,
      include: ["src/**/*.ts"],
      exclude: [
        "src/**/*.test.ts",
        "src/**/__tests__/**",
        "node_modules/**",
        "dist/**"
      ]
    }
  }
});
