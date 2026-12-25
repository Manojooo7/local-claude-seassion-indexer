import path from "node:path";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": path.resolve(import.meta.dirname) } },
  test: {
    include: ["tests/unit/**/*.test.{ts,tsx}"],
    environment: "node", // component tests opt into jsdom with a file comment
    setupFiles: ["tests/setup.ts"],
    pool: "forks", // better-sqlite3 is a native module; keep each file in its own process
  },
});
