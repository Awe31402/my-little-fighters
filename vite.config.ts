import { defineConfig } from "vitest/config";

export default defineConfig({
  server: { port: 5173 },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node", // sim 是純函式，測試不需要 DOM
  },
});
