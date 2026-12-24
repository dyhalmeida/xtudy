import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const applicationTests = "src/server/**/*.{test,spec}.ts";

export default defineConfig({
  plugins: [react()],
  resolve: { tsconfigPaths: true },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          environment: "jsdom",
          include: ["src/**/*.{test,spec}.{ts,tsx}"],
          exclude: [applicationTests],
          setupFiles: ["./vitest.setup.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "application",
          environment: "node",
          include: [applicationTests],
          globalSetup: ["./tests/setup/database.ts"],
          testTimeout: 10_000,
          hookTimeout: 30_000,
        },
      },
      {
        extends: true,
        test: {
          name: "server",
          environment: "node",
          include: ["tests/**/*.{test,spec}.ts"],
          globalSetup: ["./tests/setup/database.ts"],
          testTimeout: 30_000,
          hookTimeout: 30_000,
        },
      },
    ],
  },
});
