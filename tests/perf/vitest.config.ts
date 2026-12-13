import { defineProject } from "vitest/config";

export default defineProject({
  test: { name: "perf", include: ["*.test.ts"] },
  benchmark: { include: ["*.bench.ts"] },
});
