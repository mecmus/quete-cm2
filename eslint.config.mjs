import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist/", "coverage/", "test-results/", "playwright-report/"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { files: ["public/sw.js"], languageOptions: { globals: { self: "readonly", caches: "readonly", location: "readonly", fetch: "readonly", URL: "readonly", Response: "readonly" } } },
  { files: ["scripts/**/*.mjs"], languageOptions: { globals: { process: "readonly" } } },
);
