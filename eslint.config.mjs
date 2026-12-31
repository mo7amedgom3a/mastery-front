import { defineConfig, globalIgnores } from "eslint/config";
import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypeScript from "eslint-config-next/typescript";

export default defineConfig([
  ...nextCoreWebVitals,
  ...nextTypeScript,
  // eslint-plugin-react's version auto-detection calls an API removed in ESLint 10; pin it instead.
  { settings: { react: { version: "19.2" } } },
  globalIgnores([
    ".next/**", ".open-next/**", ".wrangler/**", "out/**", "build/**", "next-env.d.ts", "b2b_sales/**", "workers/**/.wrangler/**",
    // Third-party libraries copied from node_modules for the labs sandbox (scripts/labs-sandbox-libs.mjs).
    "workers/labs-sandbox/public/**",
  ]),
]);
