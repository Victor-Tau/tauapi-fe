import { resolve } from "node:path"
import { defineConfig } from "vitest/config"

// Local-day math (presets, heatmap, trend buckets) depends on the timezone;
// pin it so results do not change with the machine running the tests.
process.env.TZ = "Asia/Shanghai"

// Kept apart from vite.config.ts: tests need neither the dev proxy nor HTTPS.
export default defineConfig({
  resolve: {
    alias: { "@": resolve(import.meta.dirname, "./src") },
  },
  define: { __APP_VERSION__: JSON.stringify("test") },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
})
