import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

/**
 * The side panel is a normal extension page, built after the background so it
 * can add its HTML and assets to the same dist without clearing it.
 */
export default defineConfig({
  plugins: [react()],
  base: "./",
  build: {
    outDir: "dist",
    emptyOutDir: false,
    rollupOptions: { input: "sidepanel.html" }
  },
  publicDir: false
});
