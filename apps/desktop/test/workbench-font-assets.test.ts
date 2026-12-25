import { expect, test } from "vitest";
import { workbenchFontAssetInlineLimit } from "../../../scripts/workbench-font-assets.js";

test("only the two packaged Fontsource WOFF2 families override Vite's default inlining", () => {
  for (const prefix of ["/workspace/node_modules/", "C:\\workspace\\node_modules\\"]) {
    const separator = prefix.endsWith("/") ? "/" : "\\";
    const root = (family: string) => prefix + ["@fontsource-variable", family, "files", ""].join(separator);
    for (const subset of ["cyrillic-ext", "cyrillic", "greek", "vietnamese", "latin-ext", "latin"]) {
      expect(workbenchFontAssetInlineLimit(root("jetbrains-mono") + `jetbrains-mono-${subset}-wght-normal.woff2`)).toBe(
        false,
      );
    }
    for (const subset of ["4", "119", "latin", "latin-ext", "vietnamese", "cyrillic"]) {
      expect(workbenchFontAssetInlineLimit(root("noto-sans-sc") + `noto-sans-sc-${subset}-wght-normal.woff2`)).toBe(
        false,
      );
    }
  }
  for (const other of [
    "/workspace/assets/icon.svg",
    "/workspace/assets/jetbrains-mono-latin-wght-normal.woff2",
    "/workspace/assets/noto-sans-sc-119-wght-normal.woff2",
    "/workspace/node_modules/@fontsource-variable/other/files/other-latin.woff2",
    "/workspace/node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff",
    "/workspace/node_modules/@fontsource-variable/noto-sans-sc/files/LICENSE",
  ])
    expect(workbenchFontAssetInlineLimit(other)).toBeUndefined();
});
