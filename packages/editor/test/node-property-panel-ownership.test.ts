import { fileURLToPath } from "node:url";
import { build } from "vite";
import { expect, test } from "vitest";
import { measurePropertyPanelOwnership } from "./fixtures/preview-edit-ownership.mjs";

test("closed JSX and inline math carry neither the property panel nor its seven-language CodeMirror field", async () => {
  const product = await measurePropertyPanelOwnership(build, fileURLToPath(new URL("..", import.meta.url)));
  for (const owners of [product.panels, product.languageFields]) {
    expect(Object.keys(owners).sort()).toEqual(["JsxComponentView", "JsxInlineView", "MathInlineView"]);
    for (const observation of Object.values(owners)) {
      expect(observation).toEqual({ initiallyLoaded: false, presentAfterRequest: true });
    }
  }
});
