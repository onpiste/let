import { defineConfig } from "vite";

export default defineConfig({
  build: {
    outDir: "dist",
    emptyOutDir: true,
    target: "chrome120",
    sourcemap: true,
    lib: {
      entry: "src/background.ts",
      // A classic script works as both Chrome's service worker and Firefox's
      // event page, with no module-type manifest difference.
      formats: ["iife"],
      name: "CotBackground",
      fileName: () => "background.js"
    },
    rollupOptions: {
      output: { entryFileNames: "background.js" }
    }
  },
  publicDir: "public"
});
