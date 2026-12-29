"use strict";
// Selection geometry adapted from dev-ui-motion / navigation / animated-background.
// The app owns the pressed state. This layer only follows the committed selection.
const motion = (() => {
  const root = document.querySelector(".hu-app");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const colors = matchMedia("(forced-colors: active)");
  const effects = new Set();
  const stacked = () => $("workspace").clientWidth < 760;
  const canMove = () => !reduce.matches && !colors.matches;
  function play(node, frames, options) {
    if (!canMove() || !node?.animate) return;
    const fx = node.animate(frames, options);
    effects.add(fx);
    fx.onfinish = fx.oncancel = () => effects.delete(fx);
    return fx;
  }
  function cancel() {
    for (const fx of effects) fx.cancel();
    effects.clear();
  }
  let group, highlight, slide, previous;
  function position(instant) {
    const chosen = group?.querySelector("[aria-pressed=true]");
    if (!chosen) return;
    const start = highlight.getBoundingClientRect();
    slide?.cancel();
    highlight.style.width = chosen.offsetWidth + "px";
    highlight.style.transform = "translateX(" + chosen.offsetLeft + "px)";
    if (instant || !canMove() || !start.width) return;
    const end = highlight.getBoundingClientRect();
    if (!end.width || Math.abs(start.x - end.x) + Math.abs(start.width - end.width) < 1) return;
    // Use the painted bounds even if the last change is still in flight.
    const x = chosen.offsetLeft + start.x - end.x;
    slide = play(
      highlight,
      [
        { transform: "translateX(" + x + "px) scaleX(" + start.width / end.width + ")" },
        { transform: "translateX(" + chosen.offsetLeft + "px) scaleX(1)" },
      ],
      { duration: 200, easing: "cubic-bezier(.22,1,.36,1)" },
    );
  }
  const observer = new ResizeObserver(() => position(true));
  function sync() {
    const nextGroup = document.querySelector(".filters");
    const mounted = nextGroup !== group;
    if (mounted) {
      observer.disconnect();
      group = nextGroup;
      highlight = group?.querySelector("i");
      if (group) {
        observer.observe(group);
        for (const btn of group.querySelectorAll("button")) observer.observe(btn);
      }
    }
    if (group) {
      for (const btn of group.querySelectorAll("button"))
        btn.setAttribute("aria-pressed", String(btn.dataset.a === "filter:" + st.filter));
      position(mounted);
    }
    const view = hub.app + ":" + (hub.app === "books" ? st.selected + ":" + st.month + ":" + st.section : hub.tab);
    const source = st.active;
    const pane = stacked() ? st.pane : null;
    if (previous && (previous.view !== view || previous.pane !== pane)) {
      play(
        $("workspace").firstElementChild,
        [
          { opacity: 0.78, transform: "translateY(3px)" },
          { opacity: 1, transform: "none" },
        ],
        { duration: 180, easing: "cubic-bezier(.16,1,.3,1)" },
      );
    } else if (previous && previous.source !== source && st.section === "work" && hub.app === "books") {
      const rows = sortedDocs();
      const dir = rows.findIndex((d) => d.id === source) < rows.findIndex((d) => d.id === previous.source) ? -1 : 1;
      play(
        document.querySelector(".detail-scroll"),
        [
          { transform: "translateX(" + dir * 6 + "px)", opacity: 0.74 },
          { transform: "none", opacity: 1 },
        ],
        { duration: 160, easing: "ease-out" },
      );
    }
    previous = { view, source, pane };
  }
  function beforeRender() {
    const focused = document.activeElement;
    const control = focused.closest("[data-a]");
    const scope = control?.closest("header,aside,nav,.hu-toolbar,.hu-page-head,.detail-pane,.fullpage");
    const id = focused.id;
    const keepDetail = previous?.source === st.active ? document.querySelector(".detail-scroll")?.scrollTop : 0;
    const list = document.querySelector(".listbox");
    const scroll = list?.scrollTop;
    const prior = previous;
    cancel();
    return () => {
      sync();
      const sameView = prior?.view === previous.view;
      const current = document.querySelector(".listbox");
      if (current) {
        if (sameView && scroll != null) current.scrollTop = scroll;
        if (!stacked() || st.pane === "list")
          current.querySelector("tr[data-active=true]")?.scrollIntoView({ block: "nearest" });
      }
      if (sameView && keepDetail && document.querySelector(".detail-scroll"))
        document.querySelector(".detail-scroll").scrollTop = keepDetail;
      if (focused.isConnected || $("dialog").open) return;
      const related = scope?.id ? $(scope.id) : null;
      let target = id ? $(id) : null;
      if (focused.matches("tr[data-id]")) target = document.querySelector("tr[data-active=true]");
      if (sameView && focused.dataset.row != null)
        target = document.querySelector(
          '[data-row="' + focused.dataset.row + '"][data-col="' + focused.dataset.col + '"]',
        );
      if (!target && control)
        target = (related || root).querySelector('[data-a="' + CSS.escape(control.dataset.a) + '"]');
      if (!target || target.disabled || !target.getClientRects().length) target = $("work");
      target.focus({ preventScroll: true });
    };
  }
  function preference() {
    cancel();
    position(true);
  }
  function destroy() {
    observer.disconnect();
    cancel();
    group = highlight = previous = slide = null;
    reduce.removeEventListener("change", preference);
    colors.removeEventListener("change", preference);
  }
  reduce.addEventListener("change", preference);
  colors.addEventListener("change", preference);
  addEventListener("pagehide", (event) => {
    if (!event.persisted) destroy();
    else cancel();
  });
  return { sync, beforeRender, stacked, destroy };
})();
