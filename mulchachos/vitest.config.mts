import { defineConfig } from "vitest/config";
import path from "node:path";

// The money and follow-up rules are checked before every build. If one breaks, the site doesn't update.
export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname) } },
  test: { include: ["tests/**/*.test.ts"], environment: "node" },
});
