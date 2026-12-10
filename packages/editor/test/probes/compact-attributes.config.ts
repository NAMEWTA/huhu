import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  testMatch: "compact-attributes.probe.ts",
  timeout: 240_000,
  workers: 1,
  reporter: "list",
});
