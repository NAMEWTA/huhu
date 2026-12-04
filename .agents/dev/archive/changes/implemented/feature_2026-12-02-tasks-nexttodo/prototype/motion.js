// Workbench motion applied to Tasks (workbench-interaction-motion spec, all-module rules):
// 03 view crossfade, 01 narrow push/back, 05/07 centered dialogs (CSS), 13 row swipe, 14 lifted drag.
const motionOn = () => !matchMedia("(prefers-reduced-motion: reduce)").matches;
const ease = "cubic-bezier(.2, .8, .2, 1)";
const sceneOf = () => (view.query.trim() ? "search" : view.page + (view.page === "folder" ? ":" + view.folder + ":" + view.tab : ""));
let lastScene = sceneOf(),
  lastSelected = view.selected;
const renderBase = render;
render = function () {
  const scene = sceneOf(),
    wasSelected = lastSelected;
  renderBase();
  if (motionOn()) {
    if (scene !== lastScene) $("scroll").animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: "ease" });
    if ($("surface").clientWidth < 980) {
      if (view.selected && !wasSelected)
        $("detail").animate([{ transform: "translateX(100%)" }, { transform: "none" }], { duration: 220, easing: ease });
      if (!view.selected && wasSelected)
        $("main").animate([{ transform: "translateX(-7%)", filter: "brightness(.9)" }, { transform: "none", filter: "none" }], { duration: 220, easing: ease });
    }
  }
  lastScene = scene;
  lastSelected = view.selected;
};

// Touch rows: right swipe past 90px completes with the usual 5 s undo; left swipe only reveals delete,
// which then asks for confirmation like every other delete.
let swipe = null,
  swallowClick = false;
const closeReveal = (except) =>
  document.querySelectorAll(".taskrow.revealed").forEach((r) => {
    if (r === except) return;
    r.classList.remove("revealed");
    r.style.transform = "";
    r.querySelector(".swipe-delete")?.remove();
  });
document.addEventListener("pointerdown", (e) => {
  if (!e.target.closest(".taskrow.revealed")) closeReveal();
  if (e.pointerType === "mouse" || view.batch || !writable()) return;
  const r = e.target.closest(".taskrow");
  if (!r || e.target.closest(".tick,.swipe-delete")) return;
  swipe = { r, id: r.dataset.row, x: e.clientX, y: e.clientY, dx: 0, on: false };
});
document.addEventListener("pointermove", (e) => {
  if (!swipe) return;
  const dx = e.clientX - swipe.x,
    dy = e.clientY - swipe.y;
  if (!swipe.on) {
    if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) return void (swipe = null);
    if (Math.abs(dx) < 12) return;
    swipe.on = true;
    swipe.r.classList.add("swiping");
  }
  swipe.dx = Math.max(-96, Math.min(140, dx));
  swipe.r.style.transform = "translateX(" + swipe.dx + "px)";
});
const endSwipe = (cancelled) => {
  if (!swipe) return;
  const { r, id, dx, on } = swipe;
  swipe = null;
  if (!on) return;
  swallowClick = true;
  r.classList.remove("swiping");
  if (!cancelled && dx >= 90) {
    r.style.transform = "";
    toggle(M.get(data, id));
  } else if (!cancelled && dx <= -56) {
    closeReveal(r);
    r.classList.add("revealed");
    r.style.transform = "translateX(-88px)";
    if (!r.querySelector(".swipe-delete"))
      r.insertAdjacentHTML("beforeend", btn("delete-one", "删除", "Trash2", "swipe-delete", id));
  } else r.style.transform = "";
};
document.addEventListener("pointerup", () => endSwipe(false));
document.addEventListener("pointercancel", () => endSwipe(true));
document.addEventListener(
  "click",
  (e) => {
    if (!swallowClick) return;
    swallowClick = false;
    if (!e.target.closest(".swipe-delete")) {
      e.stopPropagation();
      e.preventDefault();
    }
  },
  true,
);

// Drag: the picked-up row or folder lifts; the drop still goes through the existing handlers.
document.addEventListener("dragstart", (e) => e.target.closest?.("[data-drag-folder],[data-drag-task]")?.classList.add("lifted"));
document.addEventListener("dragend", () => document.querySelectorAll(".lifted").forEach((n) => n.classList.remove("lifted")));
