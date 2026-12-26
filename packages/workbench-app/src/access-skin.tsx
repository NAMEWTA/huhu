import "@huhu/ui/style-parts/workbench-appearance.css";
import { installWorkbenchUiFonts } from "@huhu/ui/noto-fonts";
import { Button } from "@huhu/ui/controls";
import style10 from "@huhu/ui/style-parts/workbench-access-layout.css?url";
import style21 from "@huhu/ui/style-parts/workbench-button-base.css?url";
import style23 from "@huhu/ui/style-parts/workbench-button-highlight.css?url";
import style25 from "@huhu/ui/style-parts/workbench-control-surfaces.css?url";
import style32 from "@huhu/ui/style-parts/workbench-control-interactions.css?url";
import style50 from "@huhu/ui/style-parts/workbench-overlays.css?url";
import style70 from "@huhu/ui/style-parts/workbench-feedback.css?url";
import style90 from "@huhu/workbench/style-parts/workbench-chrome.css?url";
import style110 from "@huhu/workbench/style-parts/workbench-dialogs.css?url";
import { ensureRendererStyles, type RendererStyleSlot } from "./renderer-style-slots.js";
const slots = [
  [10, style10],
  [21, style21],
  [23, style23],
  [25, style25],
  [32, style32],
  [50, style50],
  [70, style70],
  [90, style90],
  [110, style110],
] as const satisfies readonly RendererStyleSlot[];
/** Access and workspace share these bytes. Fonts are still mandatory at exactly the original boundary. */
export function startAfterAccessSkin(start: () => void, showRetry: (retry: () => void) => void) {
  let busy = false;
  const run = () => {
    if (busy) return;
    busy = true;
    void Promise.all([installWorkbenchUiFonts(), ensureRendererStyles(slots)]).then(
      () => {
        busy = false;
        start();
      },
      () => {
        busy = false;
        showRetry(run);
      },
    );
  };
  run();
}
export function AccessSkinRetry({ retry }: { retry(): void }) {
  return (
    <main role="alert">
      <p>界面资源未能加载。</p>
      <Button type="button" onClick={retry}>
        重新加载界面
      </Button>
    </main>
  );
}
