// Some mobile browsers resize only the visual viewport when the keyboard opens.
// Keep the workbench's scroll containers inside it without reflowing during pinch zoom.
export function trackWebViewport(root: HTMLElement) {
  const view = root.ownerDocument.defaultView;
  const visual = view?.visualViewport;
  if (!view || !visual) return;
  let frame = 0;
  const schedule = () => {
    if (frame) return;
    frame = view.requestAnimationFrame(() => {
      frame = 0;
      if (visual.scale !== 1 || visual.height <= 0) return;
      const height = Math.floor(visual.height);
      root.style.blockSize = height < view.innerHeight - 1 ? `${height}px` : "";
      const current = root.ownerDocument.activeElement;
      if (
        current instanceof HTMLElement &&
        root.contains(current) &&
        current.matches("input, textarea, [contenteditable=true]")
      ) {
        current.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
    });
  };
  schedule();
  visual.addEventListener("resize", schedule);
  view.addEventListener("resize", schedule);
  return () => {
    visual.removeEventListener("resize", schedule);
    view.removeEventListener("resize", schedule);
    view.cancelAnimationFrame(frame);
    root.style.removeProperty("block-size");
  };
}
