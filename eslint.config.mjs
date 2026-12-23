import tsParser from "@typescript-eslint/parser";
import vitest from "@vitest/eslint-plugin";
import { defineConfig, globalIgnores } from "eslint/config";

// ESLint only runs the Vitest rules. Everything else is owned by Biome.
export default defineConfig([
  globalIgnores([".next/**", "out/**", "build/**", "coverage/**"]),
  {
    files: ["**/*.{test,spec}.{ts,tsx}"],
    languageOptions: {
      parser: tsParser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: { vitest },
    rules: vitest.configs.recommended.rules,
  },
]);
