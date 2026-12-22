/* HUHU Offline Prototype — Clipped dev-ui-motion Primitives (Transform/Opacity Only) */
(function () {
  "use strict";

  function isReducedMotion(state) {
    return (
      state.motion === "system-reduced" ||
      state.motion === "manual-reduced" ||
      (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches && state.motion !== "normal")
    );
  }

  /**
   * 01. Clipped @part animated-background:
   * Measures once on active change and drives plate ONLY via transform: translateX() scaleX()
   * (zero runtime plate.style.width mutation, committed selection only!).
   */
  function syncAllSegmentedPlates(rootEl) {
    const groups = (rootEl || document).querySelectorAll(".hu-segmented");
    groups.forEach((group) => {
      const plate = group.querySelector(".hu-segmented-plate");
      const active = group.querySelector(".hu-segmented-btn.active");
      if (!plate || !active) return;
      const gRect = group.getBoundingClientRect();
      const aRect = active.getBoundingClientRect();
      if (aRect.width <= 0) return;
      const x = aRect.left - gRect.left - 1 + 8;
      const w = Math.max(12, aRect.width - 16);
      plate.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0) scaleX(${w.toFixed(1)})`;
    });
  }

  /**
   * 02. Q7-A Vector Lucide Sun/Moon vs Q7-B v0.0.23 Pixel-Particle ThemeToggle
   */
  function renderThemeToggleMarkup(q7, mode, modePref) {
    const label = modePref === "system" ? `跟随系统（当前${mode === "dark" ? "暗" : "亮"}）` : mode === "dark" ? "暗色模式" : "亮色模式";
    if (q7 === "B") {
      // 5x5 pixel sun (light) vs crescent moon (dark) matrix
      const sunMap = [
        1, 0, 1, 0, 1,
        0, 1, 1, 1, 0,
        1, 1, 1, 1, 1,
        0, 1, 1, 1, 0,
        1, 0, 1, 0, 1,
      ];
      const moonMap = [
        0, 1, 1, 1, 0,
        1, 1, 0, 0, 0,
        1, 1, 0, 0, 0,
        1, 1, 0, 0, 0,
        0, 1, 1, 1, 0,
      ];
      const map = mode === "dark" ? moonMap : sunMap;
      return `<span class="hu-pixel-toggle" title="Q7-B 像素粒子：${label}" aria-hidden="true">${map
        .map((v) => `<span class="hu-pixel-dot${v ? " on" : ""}"></span>`)
        .join("")}</span>`;
    }
    // Q7-A: crisp 1.5px vector Lucide sun/moon
    const ic = mode === "dark" ? window.HUHU_DATA.ICONS.moon : window.HUHU_DATA.ICONS.sun;
    return `<span title="Q7-A 矢量日月：${label}" aria-hidden="true" style="display:inline-flex;align-items:center">${ic}</span>`;
  }

  /**
   * 12. Clipped @part dot-progress / matrix-check (STRICTLY real byte transfers only!)
   */
  function renderDotProgress(pct, status) {
    const cells = 32;
    const filled = Math.round((Math.max(0, Math.min(100, pct)) / 100) * cells);
    let html = `<div class="hu-dot-matrix" role="progressbar" aria-valuenow="${Math.round(pct)}" aria-valuemin="0" aria-valuemax="100" aria-label="传输进度 ${Math.round(pct)}%">`;
    for (let i = 0; i < cells; i++) {
      let cls = "hu-dot-cell";
      if (i < filled) {
        cls += status === "done" ? " done" : status === "paused" || status === "interrupted" ? " paused" : " filled";
      }
      html += `<span class="${cls}"></span>`;
    }
    html += `</div>`;
    return html;
  }

  function formatKbd(shortcut, platform) {
    const mapped =
      platform === "mac"
        ? shortcut.replace(/Mod\+/g, "⌘").replace(/Shift\+/g, "⇧").replace(/Alt\+/g, "⌥")
        : shortcut.replace(/Mod\+/g, "Ctrl+");
    return `<kbd class="hu-kbd">${mapped}</kbd>`;
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function highlightMatch(text, query) {
    const safe = escapeHtml(text);
    const q = (query || "").trim();
    if (!q) return safe;
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return safe.replace(new RegExp(`(${escaped})`, "gi"), '<mark class="hu-hl">$1</mark>');
  }

  window.HUHU_MOTION = {
    isReducedMotion,
    syncAllSegmentedPlates,
    renderThemeToggleMarkup,
    renderDotProgress,
    formatKbd,
    escapeHtml,
    highlightMatch,
  };
})();
