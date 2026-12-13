import type { Locator } from "@playwright/test";

// Diagnostic replay only. Keep the listeners out of the UX12 budget and never export
// DOM text, URLs, request data or browser events from the disposable workbench.
export function observeInboxSelection(pane: Locator) {
  return pane.evaluateHandle((root) => {
    const controller = new AbortController();
    const { signal } = controller;
    const preview = '[data-testid="capture-item"]';
    const record = (value: string | null | undefined) => (value && /^cap-uxmotion[a-z0-9]{1,2}$/.test(value) ? value : null);
    const rowId = (node: Element | null) => record(node?.closest("[data-record-id]")?.getAttribute("data-record-id"));
    const titleIndex = (node: Element | null) => node?.textContent?.trim().match(/^UX12 收件 (\d{1,3})$/)?.[1] ?? null;
    const describe = (node: Element | null) => ({
      tag: node?.localName,
      row: rowId(node),
      preview: !!node?.closest(preview),
      swipeOpen: !!node?.closest("[data-capture-row][data-open]"),
      detail: record(node?.closest("[data-detail-capture-id]")?.getAttribute("data-detail-capture-id")),
      inert: !!node?.closest("[inert]"),
    });
    const state = () => ({
      at: performance.now(),
      layout: root.getAttribute("data-layout"),
      route: record(location.pathname.match(/^\/inbox\/([^/]+)$/)?.[1]),
      selected: Array.from(root.querySelectorAll(`${preview}[aria-current="true"]`), rowId),
      focus: describe(document.activeElement),
      layers: Array.from(root.querySelectorAll("[data-detail-capture-id]"), (article) => ({
        id: record(article.getAttribute("data-detail-capture-id")),
        title: titleIndex(article.querySelector("h2")),
        layer: article.closest("[data-layer]")?.getAttribute("data-layer"),
        blocked: !!article.closest('[inert], [hidden], [aria-hidden="true"]'),
      })),
    });
    const order = () =>
      Array.from(root.querySelectorAll('[data-record-id="cap-uxmotion0"], [data-record-id="cap-uxmotion1"]'), (row) => ({
        id: rowId(row),
        position: Number(row.closest("[aria-posinset]")?.getAttribute("aria-posinset")),
        title: titleIndex(row.querySelector("strong")),
        top: row.getBoundingClientRect().top,
      }));
    function checkpoint(phase: string) {
      const active = root.querySelector('.hu-master-detail-detail [data-layer="active"]');
      return {
        phase,
        ...state(),
        order: order(),
        viewport: [innerWidth, innerHeight],
        detailMoving: active?.getAnimations().some((animation) => animation.playState === "running") ?? false,
        visibleTitles: Array.from(root.querySelectorAll("[data-detail-capture-id] h2"))
          .filter((node) => node.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
          .map(titleIndex),
      };
    }
    const checkpoints = [checkpoint("before")];
    function snapshot(phase: string) {
      checkpoints.push(checkpoint(phase));
    }
    const changes: ReturnType<typeof state>[] = [];
    const changed = () => changes.push(state());
    const observer = new MutationObserver(changed);
    observer.observe(root, { subtree: true, attributeFilter: ["aria-current", "data-layer", "data-layout", "inert"] });
    root.addEventListener("focusin", changed, { signal });

    // SwipeActionRow can cancel a trusted click shortly after its own scroller moves.
    // Distinguish that from vertical scrolling of the virtual list.
    const scrolls: { type: string; at: number; row: string | null; left: number; top: number }[] = [];
    function scroll(event: Event) {
      const target = event.target;
      if (!(target instanceof Element) || !target.matches(".hu-swipe-row-scroller, .hu-resource-list")) return;
      const row = target.matches(".hu-swipe-row-scroller") ? rowId(target.querySelector(preview)) : null;
      scrolls.push({ type: event.type, at: performance.now(), row, left: target.scrollLeft, top: target.scrollTop });
    }
    for (const type of ["scroll", "scrollend"]) root.addEventListener(type, scroll, { capture: true, passive: true, signal });

    const bubbled = new WeakSet<Event>();
    function hit(event: MouseEvent) {
      const target = event.target instanceof Element ? event.target : null;
      const point = document.elementFromPoint(event.clientX, event.clientY);
      const data = {
        type: event.type,
        trusted: event.isTrusted,
        detail: event.detail,
        pointer: event instanceof PointerEvent ? event.pointerType : null,
        timeStamp: event.timeStamp,
        x: event.clientX,
        y: event.clientY,
        target: describe(target),
        point: describe(point),
        order: order(),
        ...state(),
      };
      // Read cancellation only after React's capture and bubble handlers have run.
      return () => ({ ...data, prevented: event.defaultPrevented, bubbled: bubbled.has(event) });
    }
    const hits: ReturnType<typeof hit>[] = [];
    for (const type of ["pointerdown", "click"] as const) {
      document.addEventListener(type, (event) => hits.push(hit(event)), { capture: true, passive: true, signal });
      document.addEventListener(type, (event) => bubbled.add(event), { passive: true, signal });
    }
    window.addEventListener("resize", () => snapshot("resize"), { signal });
    return {
      snapshot,
      finish() {
        controller.abort();
        observer.disconnect();
        snapshot("finish");
        return { checkpoints, hits: hits.map((read) => read()), scrolls, changes };
      },
    };
  });
}
