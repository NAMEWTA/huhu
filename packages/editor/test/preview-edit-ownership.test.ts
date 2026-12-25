import path from "node:path";
import { build } from "vite";
import { expect, test } from "vitest";
import { measurePreviewModalOwnership } from "./fixtures/preview-edit-ownership.mjs";

test("both production node views retain exactly one source modal, but neither statically ships it", async () => {
  const r = await measurePreviewModalOwnership(build, path.join(import.meta.dirname, ".."));
  expect(r).toEqual({
    "code-preview-owner": { initiallyLoaded: false, presentAfterRequest: true },
    "jsx-preview-owner": { initiallyLoaded: false, presentAfterRequest: true },
  });
});
