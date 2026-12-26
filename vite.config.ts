import { readBuildInfo } from "./scripts/build-info.ts";
import { resolve } from "node:path";
import { defineConfig } from "vite";

const buildInfo = readBuildInfo();

export default defineConfig({
  define: { __PAGESHELF_BUILD__: JSON.stringify(buildInfo) },
  plugins: [{
    name: "pageshelf-build-info",
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "build-info.json", source: JSON.stringify(buildInfo, null, 2) + "\n" });
    },
  }],
  root: "src-ui",
  publicDir: "static",
  base: "./",
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
  },
  build: {
    rolldownOptions: {
      input: [resolve("src-ui/index.html"), resolve("src-ui/preview.html")],
    },
    outDir: "../dist",
    emptyOutDir: true,
    assetsInlineLimit: 0,
  },
});
