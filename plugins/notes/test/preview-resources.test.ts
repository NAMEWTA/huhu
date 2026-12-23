// @vitest-environment jsdom
import { expect, test } from "vitest";
import { previewResources } from "../src/ui/viewers/preview-resources.js";

test("预览只申请保存页中的实际相对资源，并保留中文路径", () => {
  const source = [
    '<base href="https://other.invalid/">',
    '<link rel="stylesheet" href="assets/theme.css">',
    '<script src="./assets/app.mjs?version=1"></script>',
    '<img src="assets/%E5%9B%BE.png">',
    '<img src="assets/图.png">',
    '<video src="../movie.mp4" poster="assets/frame.png"></video>',
    '<img src="../../outside.png">',
    '<img src="/other-preview.png">',
    '<img src="//host.invalid/other.png">',
    '<img src="data:image/png;base64,fake">',
    '<img src="assets/%2F.png">',
    '<a href="private.png">不为导航授权</a>',
  ].join("");
  expect(previewResources("Docs/预览.html", source).sort()).toEqual([
    "Docs/assets/app.mjs",
    "Docs/assets/frame.png",
    "Docs/assets/theme.css",
    "Docs/assets/图.png",
    "movie.mp4",
  ]);
  expect(document.querySelector("script")).toBeNull();
});
