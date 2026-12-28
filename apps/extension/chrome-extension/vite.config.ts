import { resolve } from "node:path";

import libAssetsPlugin from "@laynezh/vite-plugin-lib-assets";
import { defineConfig, type PluginOption } from "vite";

import { watchPublicPlugin, watchRebuildPlugin } from "@runlet/extension-hmr";
import {
  runletUrl,
  isDev,
  isProduction,
  watchOption
} from "@runlet/extension-vite-config";

import makeManifestPlugin from "./utils/plugins/make-manifest-plugin";

const rootDir = resolve(__dirname);
const srcDir = resolve(rootDir, "src");

const outDir = resolve(rootDir, "..", "dist");

export default defineConfig(({ mode }) => {
  return {
    resolve: {
      alias: {
        "@root": rootDir,
        "@src": srcDir,
        "@assets": resolve(srcDir, "assets")
      },
      conditions: ["browser", "module", "import", "default"],
      mainFields: ["browser", "module", "main"]
    },
    server: {
      // Restrict CORS to only allow localhost
      cors: {
        origin: ["http://localhost:5173", "http://localhost:3000"],
        methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        credentials: true
      },
      host: "localhost",
      sourcemapIgnoreList: false
    },
    plugins: [
      libAssetsPlugin({
        outputPath: outDir
      }) as PluginOption,
      watchPublicPlugin(),
      makeManifestPlugin({ outDir }),
      isDev && watchRebuildPlugin({ reload: true, id: "chrome-extension-hmr" })
    ],
    publicDir: resolve(rootDir, "public"),
    build: {
      lib: {
        formats: ["iife"],
        entry: resolve(__dirname, "src/background/index.ts"),
        name: "BackgroundScript",
        fileName: "background"
      },
      outDir,
      emptyOutDir: false,
      sourcemap: isDev,
      minify: isProduction,
      reportCompressedSize: isProduction,
      watch: watchOption,
      rollupOptions: {
        external: [
          "chrome",
          "@puppeteer/browsers"
          // 'chromium-bidi/lib/cjs/bidiMapper/BidiMapper.js'
        ],
        output: {
          // Ensure tree-shaking works properly
          preserveModules: false,
          // Map external modules to globals
          globals: {
            "@puppeteer/browsers": "undefined"
          }
        }
      }
    },

    define: {
      __DEV__: JSON.stringify(isDev),
      __RUNLET_URL__: JSON.stringify(runletUrl)
    },

    envDir: "../",
    envPrefix: "VITE_"
  };
});
