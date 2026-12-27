export function observeDrawerBounds(dialog: HTMLDialogElement) {
  const doc = dialog.ownerDocument;
  const win = doc.defaultView;
  const viewport = win?.visualViewport;
  // Only the desktop host marks its title bar with a platform. Its height
  // includes the native overlay and may grow with density or window zoom.
  const titlebar = (dialog.closest(".hu-app") ?? doc).querySelector<HTMLElement>(".hu-app > header[data-platform]");
  const measure = () => {
    let chrome: string | undefined;
    if (titlebar) {
      const bottom = titlebar.getBoundingClientRect().bottom;
      chrome =
        bottom > 0
          ? `${Math.ceil(bottom)}px`
          : getComputedStyle(titlebar).getPropertyValue("--shell-window-height").trim() || "40px";
    }
    if (viewport) {
      const { offsetTop, height } = viewport;
      dialog.style.setProperty("--hu-drawer-viewport-top", `${offsetTop}px`);
      dialog.style.setProperty("--hu-drawer-viewport-bottom", `${offsetTop + height}px`);
    }
    if (chrome) dialog.style.setProperty("--hu-drawer-chrome", chrome);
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
