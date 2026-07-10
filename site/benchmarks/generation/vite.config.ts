import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const benchmarkRoot = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  root: benchmarkRoot,
  publicDir: false,
  build: {
    emptyOutDir: true,
    outDir: fileURLToPath(new URL("./dist", import.meta.url)),
    target: "es2022",
  },
});
