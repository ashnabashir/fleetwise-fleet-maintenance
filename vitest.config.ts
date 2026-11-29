import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    pool: "threads",
    isolate: false,
    maxWorkers: 1,
    testTimeout: 15_000,
    coverage: {
      reporter: ["text", "html"],
      include: ["src/domain/**/*.ts"],
    },
  },
});
