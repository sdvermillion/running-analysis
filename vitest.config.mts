import path from "path";
import { defineConfig } from "vitest/config";

// Mirrors tsconfig.json's "@/*" path alias — needed the first time a test
// imports a module that itself imports another module via "@/..." (Vitest
// doesn't read tsconfig paths on its own).
export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  test: {
    // Excludes Claude Code's worktree checkouts (.claude/worktrees/**),
    // which otherwise duplicate every test they contain a copy of.
    exclude: ["**/node_modules/**", "**/.claude/**"],
  },
});
