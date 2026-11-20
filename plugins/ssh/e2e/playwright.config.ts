import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  testMatch: ["forwarding.spec.ts", "monitoring.spec.ts"],
  timeout: 60_000,
  workers: 1,
  reporter: "list",
  use: { trace: "retain-on-failure" },
});
