import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const includeBuildSource = (config) =>
  config.ignores
    ? {
        ...config,
        ignores: config.ignores.filter((pattern) => pattern !== "build/**"),
      }
    : config;

const eslintConfig = defineConfig([
  ...nextVitals.map(includeBuildSource),
  ...nextTs.map(includeBuildSource),
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
