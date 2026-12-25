import path from "node:path";
import { expect, test } from "vitest";
import { build } from "vite";
import { measureNotificationOwners } from "./fixtures/notice-presentation-owners.mjs";
test("closed Home ships the real bell but not the panel; opening and direct Health own the full served presentation", async () => {
  const result = await measureNotificationOwners(build, path.resolve(import.meta.dirname, "../../.."));
  const shell = { shell: true, trigger: true, badgeMotion: true };
  const fields = { rows: true, island: true, footer: true };
  expect(result.coldHome.initial).toMatchObject({
    ...shell,
    rows: false,
    island: false,
    footer: false,
    listModule: false,
  });
  expect(result.coldHome.afterRequest).toMatchObject({ ...shell, ...fields, listModule: true });
  expect(result.directHealth.initial).toMatchObject({ ...shell, ...fields, listModule: true });
  expect(result.publicStyles.initial).toMatchObject({ ...shell, ...fields });
});
