// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import "./vendor-jsdom-setup";

const delegates = vi.hoisted(() => ({ image: vi.fn(async () => ({ ok: true, via: "browser" })) }));
vi.mock("@/lib/copy-image", () => ({ copyImage: delegates.image }));
vi.mock("@lingui/core/macro", () => import("../src/vendor/open-knowledge/app/tests/lingui-macro-shim"));
vi.mock("@lingui/react/macro", () => import("../src/vendor/open-knowledge/app/tests/lingui-macro-shim"));

type Clip = typeof import("../src/vendor/open-knowledge/app/src/editor/clipboard/index");
type Tab = typeof import("../src/vendor/open-knowledge/app/src/editor/preview-tab-promotion");
type PmClip = Pick<Clip, "OPT_OUT_ATTR" | "buildClipboardState">;
type PmTab = Pick<
  Tab,
  "requestPreviewTabPromotion" | "requestPreviewTabPromotionForTab" | "subscribePreviewTabPromotion"
>;

it("shares one actual image capture and one tab subscription between native and rich entry consumers", async () => {
  const events = vi.spyOn(document, "addEventListener");
  try {
    // The parent has the single original entry for both consumers. The independently compiled
    // caller graph proves the product's actual new owner paths rather than using this fallback as that proof.
    const clip = import.meta.glob<PmClip>("../src/vendor/open-knowledge/app/src/editor/clipboard/{index,rich}.ts");
    const tabs = import.meta.glob<PmTab>(
      "../src/vendor/open-knowledge/app/src/editor/preview-tab-{intent,promotion}.ts",
    );
    const c = "../src/vendor/open-knowledge/app/src/editor/clipboard/";
    const t = "../src/vendor/open-knowledge/app/src/editor/preview-tab-";
    const sourceClip = await import("../src/vendor/open-knowledge/app/src/editor/clipboard/index");
    const sourceTab = await import("../src/vendor/open-knowledge/app/src/editor/preview-tab-promotion");
    const richClip = await (clip[c + "rich.ts"] ?? clip[c + "index.ts"]!)();
    const richTab = await (tabs[t + "intent.ts"] ?? tabs[t + "promotion.ts"]!)();
    expect(richClip.OPT_OUT_ATTR).toBe(sourceClip.OPT_OUT_ATTR);
    expect(richClip.buildClipboardState).toBe(sourceClip.buildClipboardState);
    expect(events.mock.calls.filter(([type, , capture]) => type === "copy" && capture === true)).toHaveLength(1);
    const image = document.createElement("img");
    image.src = "http://localhost/synthetic-clipboard-owner.png";
    const pm = document.createElement("div");
    pm.className = "ProseMirror";
    pm.append(image);
    document.body.append(pm);
    try {
      const normal = new Event("copy", { bubbles: true, cancelable: true });
      image.dispatchEvent(normal);
      expect(normal.defaultPrevented).toBe(true);
      expect(delegates.image).toHaveBeenCalledTimes(1);
      expect(delegates.image).toHaveBeenCalledWith({ src: image.src });
      document.body.append(image);
      const outside = new Event("copy", { bubbles: true, cancelable: true });
      image.dispatchEvent(outside);
      expect(outside.defaultPrevented).toBe(false);
      expect(delegates.image).toHaveBeenCalledTimes(1);
    } finally {
      image.remove();
      pm.remove();
    }
    const first = vi.fn(),
      second = vi.fn();
    const stopFirst = sourceTab.subscribePreviewTabPromotion(first);
    const stopSecond = (() => {
      try {
        richTab.requestPreviewTabPromotionForTab("synthetic-tab-a");
        expect(first).toHaveBeenCalledExactlyOnceWith("synthetic-tab-a");
        return richTab.subscribePreviewTabPromotion(second);
      } finally {
        // The original unregister must not remove a newly installed genuine listener.
        stopFirst();
      }
    })();
    try {
      sourceTab.requestPreviewTabPromotionForTab("synthetic-tab-b");
      expect(second).toHaveBeenCalledExactlyOnceWith("synthetic-tab-b");
      expect(first).toHaveBeenCalledTimes(1);
    } finally {
      stopSecond();
    }
    richTab.requestPreviewTabPromotionForTab("synthetic-tab-c");
    expect(second).toHaveBeenCalledTimes(1);
  } finally {
    events.mockRestore();
  }
});
