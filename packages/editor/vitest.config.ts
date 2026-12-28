import { configDefaults, defineConfig } from "vitest/config";
import { okAliases } from "./build/aliases.mjs";

// 默认测试（pnpm test）只跑 Huhu 自有测试；上游迁入的测试在 vitest.vendor.config.ts（pnpm test:vendor），e2e 走 playwright.vendor.config.ts
export default defineConfig({
  esbuild: { jsx: "automatic" },
  resolve: { alias: okAliases(import.meta.dirname) },
  test: {
    // 根 test 和编辑器 typecheck 都用 node --test 执行这份工程配置检查。
    exclude: [
      ...configDefaults.exclude,
      "src/vendor/**",
      "test/e2e/**",
      "harness-dist/**",
      "build/typecheck-projects.test.mjs",
    ],
  },
});
