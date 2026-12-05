import { defineConfig } from "vite";
import preact from "@preact/preset-vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// Two builds from one source:
//   default  -> dist/      installable offline PWA (service worker + manifest)
//   single   -> dist-single/index.html, one self-contained file for the claude.ai artifact
//   android  -> dist-android/, wrapped by Capacitor into the Android app (no service worker)
const OUT: Record<string, string> = { single: "dist-single", android: "dist-android" };
export default defineConfig(({ mode }) => ({
  base: "./",
  plugins: mode === "single" ? [preact(), viteSingleFile()] : [preact()],
  define: { __PWA__: JSON.stringify(!OUT[mode]), __ANDROID__: JSON.stringify(mode === "android") },
  build: {
    outDir: OUT[mode] || "dist",
    emptyOutDir: true,
    copyPublicDir: !OUT[mode],
  },
  test: { environment: "node" },
}));
