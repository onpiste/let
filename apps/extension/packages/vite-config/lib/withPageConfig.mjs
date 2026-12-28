import react from "@vitejs/plugin-react-swc";
import deepmerge from "deepmerge";
import { defineConfig } from "vite";

import { watchRebuildPlugin } from "@runlet/extension-hmr";

import { runletUrl, isDev, isProduction } from "./env.mjs";

export const watchOption = isDev
  ? {
      buildDelay: 100,
      chokidar: {
        ignored: [/\/packages\/.*\.map$/]
      }
    }
  : undefined;

/**
 * @typedef {import('vite').UserConfig} UserConfig
 * @param {UserConfig} config
 * @returns {UserConfig}
 */
export function withPageConfig(config) {
  return defineConfig(
    deepmerge(
      {
        base: "",
        plugins: [react(), isDev && watchRebuildPlugin({ refresh: true })],
        server: {
          sourcemapIgnoreList: false
        },
        build: {
          sourcemap: isDev,
          minify: isProduction,
          reportCompressedSize: isProduction,
          emptyOutDir: isProduction,
          watch: watchOption,
          rollupOptions: {
            external: ["chrome"]
          }
        },
        define: {
          __DEV__: JSON.stringify(isDev),
          __RUNLET_URL__: JSON.stringify(runletUrl),
          "process.env.NODE_ENV": isDev ? `"development"` : `"production"`
        },
        envDir: "../.."
      },
      config
    )
  );
}
