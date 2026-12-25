export function observeDrawerBounds(dialog: HTMLDialogElement) {
  const doc = dialog.ownerDocument;
  const win = doc.defaultView;
  const viewport = win?.visualViewport;
  // Only the desktop host marks its title bar with a platform. Its height
  // includes the native overlay and may grow with density or window zoom.
  const titlebar = (dialog.closest(".hu-app") ?? doc).querySelector<HTMLElement>(".hu-app > header[data-platform]");
  const measure = () => {
    if (titlebar) {
      const bottom = titlebar.getBoundingClientRect().bottom;
      const height =
        bottom > 0
          ? `${Math.ceil(bottom)}px`
          : getComputedStyle(titlebar).getPropertyValue("--shell-window-height").trim() || "40px";
      dialog.style.setProperty("--hu-drawer-chrome", height);
    }
    if (viewport) {
      dialog.style.setProperty("--hu-drawer-viewport-top", `${viewport.offsetTop}px`);
      dialog.style.setProperty("--hu-drawer-viewport-bottom", `${viewport.offsetTop + viewport.height}px`);
    }
  };
  measure();
  const observer = titlebar && typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
  if (titlebar) observer?.observe(titlebar, { box: "border-box" });
  win?.addEventListener("resize", measure);
  viewport?.addEventListener("resize", measure);
  viewport?.addEventListener("scroll", measure);
  return () => {
    observer?.disconnect();
    win?.removeEventListener("resize", measure);
    viewport?.removeEventListener("resize", measure);
    viewport?.removeEventListener("scroll", measure);
  };
}
