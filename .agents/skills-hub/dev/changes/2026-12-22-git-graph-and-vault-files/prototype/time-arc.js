"use strict";

// Adapted from dev-ui-motion / sunrise-time-picker. A minute maps to x, never to distance along the path.
const minutesPerDay = 24 * 60;
const lastMinute = minutesPerDay - 1;
const fractionOfDay = (minutes) => (minutes === lastMinute ? 1 : minutes / minutesPerDay);
const arcX = (t) => 30 + 540 * t;
const arcY = (t) => 146 - 90 * Math.sin(Math.PI * t);
const arcStops = [
  [0, "night", "夜间", "Moon"],
  [360, "morning", "上午", "Sunrise"],
  [720, "day", "下午", "Sun"],
  [1020, "evening", "傍晚", "Sunset"],
  [1140, "night", "夜间", "Moon"],
];
const quickTimes = [
  [-15, "−15 分", "提前 15 分", "RotateCcw"],
  ["hour", "整点", "整点", "Clock"],
  [15, "+15 分", "推后 15 分", "RotateCw"],
];

// Only build the ruler on opening. Five major marks and four subdivisions per hour stay fixed.
function horizon() {
  let arc = "",
    rays = "",
    hours = "",
    quarters = "";
  for (let i = 0; i <= 216; i++) {
    const t = i / 216,
      x = arcX(t).toFixed(2),
      y = arcY(t).toFixed(2);
    arc += `${i ? "L" : "M"}${x} ${y}`;
    const length = (i % 9 === 0 ? 24 : 13) * (0.3 + 0.7 * Math.sin(Math.PI * t));
    rays += `M${x} ${y}v${length.toFixed(2)}`;
  }
  for (let i = 0; i <= 96; i++) {
    const d = `M${arcX(i / 96)} 168v-${i % 24 === 0 ? 21 : i % 4 === 0 ? 12 : 6}`;
    if (i % 4 === 0) hours += d;
    else quarters += d;
  }
  return `<svg class="orbit" viewBox="0 0 600 200" aria-hidden="true" fill="none">
    <defs><linearGradient id="spectrum">
      <stop stop-color="#9882ff" stop-opacity=".38"/><stop offset=".16" stop-color="#de9aff"/>
      <stop offset=".32" stop-color="#ffa9ab"/><stop offset=".5" stop-color="#fff5c5"/>
      <stop offset=".65" stop-color="#ffc297"/><stop offset=".82" stop-color="#c6a4ff"/>
      <stop offset="1" stop-color="#879cff" stop-opacity=".32"/>
    </linearGradient></defs>
    <path d="${rays}" stroke="url(#spectrum)" opacity=".28"/>
    <path d="${arc}" stroke="url(#spectrum)" stroke-width="8" opacity=".55" style="filter:blur(6px)"/>
    <path d="${arc}" stroke="url(#spectrum)" stroke-width="2.3"/>
    <path d="${quarters}" stroke="currentColor" stroke-width="1.5" opacity=".32"/>
    <path d="${hours}" stroke="currentColor" stroke-width="1.9" opacity=".72"/>
  </svg>`;
}

function timeCard(snap) {
  return `<section id="sky" aria-label="提醒时间">
    <div class="sky-head">
      <span class="sky-symbol" aria-hidden="true"></span><strong id="period"></strong>
      <span class="sky-meter" aria-hidden="true">${"<i></i>".repeat(7)}</span>
      <label class="snap-label"><span id="interval"></span><input id="snap" type="checkbox" role="switch" aria-label="按 5 分钟吸附" ${snap ? "checked" : ""}></label>
    </div>
    <div class="sky-readout">
      <div class="time-digits">
        <span class="roll-digits" aria-hidden="true"></span>
        <input type="text" inputmode="text" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" maxlength="5" aria-label="精确时间（24 小时，HH:mm）" id="hour" required>
      </div>
      ${tool("step:-60", "提前一小时", "ChevronLeft")}${tool("step:60", "推后一小时", "ChevronRight")}
    </div>
    <div id="skyArt">
      ${horizon()}
      <div class="sky-labels" aria-hidden="true">${["00", "06", "12", "18", "24"].map((h) => `<span>${h}</span>`).join("")}</div>
      <div class="sky-guide" aria-hidden="true"></div>
      <div class="sky-point" aria-hidden="true">
        <div class="orb">
          <svg viewBox="0 0 32 32"><path d="M25.2 21A12.3 12.3 0 0 1 11 6.6 11.7 11.7 0 1 0 25.2 21Z"/>
            <path d="M21 3l1.15 4.1L26 8.4l-3.85 1.2L21 14l-1.1-4.4L16 8.4l3.9-1.3z"/></svg>
        </div>
      </div>
      <input id="day" type="range" aria-label="全天时间" min="0" max="1439" step="1">
    </div>
    <div class="sky-beam" aria-hidden="true"></div>
    <div class="sky-shortcuts">${quickTimes
      .map(([by, label, , glyph]) =>
        btn(
          "step:" + by,
          `<span class="quick-icon">${icon(glyph)}</span><span>${label}<strong></strong></span>`,
        ),
      )
      .join("")}</div>
  </section>`;
}

// Roll changed digits only. Rapid reversals take over the current transform without queuing animations.
function rollDigits(root, text, direction) {
  if (!root.children.length) {
    root.innerHTML = [...text].map((d) => `<span>${d}</span>`).join("");
    return;
  }
  [...root.children].forEach((slot, i) => {
    if (slot.textContent === text[i]) return;
    const old = slot.textContent;
    const previous = slot.getAnimations()[0];
    const progress = previous?.effect.getComputedTiming().progress ?? 1;
    previous?.cancel();
    slot.dataset.old = old;
    slot.textContent = text[i];
    if (!direction || !slot.animate) return;
    const distance = Math.sign(direction) * 100;
    slot.style.setProperty("--offset", -distance + "%");
    slot.animate(
      [{ transform: `translateY(${distance * Math.max(0.25, progress)}%)` }, { transform: "translateY(0)" }],
      { duration: 155, easing: "cubic-bezier(.22,.65,.22,1)" },
    );
  });
}

function mountTimeArc(s) {
  const sky = $("#sky"),
    arc = $("#skyArt"),
    range = $("#day"),
    hour = $("#hour");
  const digits = sky.querySelector(".roll-digits"),
    buttons = sky.querySelectorAll(".sky-shortcuts button");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const forced = matchMedia("(forced-colors: active)");
  let pointer = null,
    idle,
    beforeDrag;
  function snapLabel() {
    $("#interval").textContent = s.snap ? "5 分钟" : "1 分钟";
  }
  function placePoint(t) {
    const x = arcX(t) / 6,
      y = arcY(t) / 2;
    arc.style.setProperty("--x", x + "%");
    arc.style.setProperty("--y", y + "%");
    arc.style.setProperty("--slope", Math.atan((-Math.PI / 6) * Math.cos(Math.PI * t)) + "rad");
  }
  function active() {
    clearTimeout(idle);
    sky.classList.add("is-active");
    if (pointer === null) idle = setTimeout(() => sky.classList.remove("is-active"), 850);
  }
  function select(m, animate = true) {
    m = Math.max(0, Math.min(lastMinute, m));
    const previous = s.minutes;
    s.minutes = m;
    const [, phase, label, glyph] = arcStops.findLast(([start]) => m >= start);
    if (sky.dataset.phase !== phase) {
      sky.dataset.phase = phase;
      $("#period").textContent = label;
      sky.querySelector(".sky-symbol").innerHTML = icon(glyph);
    }
    const display = clock(m);
    hour.value = display;
    range.value = m;
    range.setAttribute("aria-valuetext", label + " " + display);
    rollDigits(digits, display, animate && !reduced.matches ? m - previous : 0);
    if (pointer === null) placePoint(fractionOfDay(m));
    sky.querySelector('[data-act="step:-60"]').disabled = m < 60;
    sky.querySelector('[data-act="step:60"]').disabled = m > lastMinute - 60;
    quickTimes.forEach(([by, , name], i) => {
      const target = by === "hour" ? m - (m % 60) : m + by;
      const out = target < 0 || target > lastMinute;
      buttons[i].disabled = out;
      buttons[i].querySelector("strong").textContent = out ? "—" : clock(target);
      buttons[i].setAttribute("aria-label", name + " " + (out ? "超出当天" : clock(target)));
    });
    if (animate && m !== previous) active();
  }
  function move(e) {
    if (pointer !== e.pointerId) return;
    const rect = arc.getBoundingClientRect();
    const t = Math.min(1, Math.max(0, ((e.clientX - rect.left) / rect.width - 0.05) / 0.9));
    placePoint(t);
    const step = s.snap ? 5 : 1;
    // 24 is a boundary. Give each hour equal width before clamping to the last valid minute.
    const m = Math.min(lastMinute, Math.round((t * minutesPerDay) / step) * step);
    if (m !== s.minutes || !hour.validity.valid) select(m);
  }
  function release(e) {
    if (pointer === null || e.pointerId !== pointer) return;
    if (e.type === "pointerup") move(e);
    pointer = null;
    if (e.type === "pointerup") placePoint(fractionOfDay(s.minutes));
    else select(beforeDrag, false);
    active();
  }
  arc.onpointerdown = (e) => {
    if (e.button !== 0 || pointer !== null || !e.isPrimary || forced.matches) return;
    e.preventDefault();
    range.focus({ preventScroll: true });
    pointer = e.pointerId;
    beforeDrag = s.minutes;
    arc.setPointerCapture(pointer);
    active();
    move(e);
  };
  arc.onpointermove = move;
  arc.onpointerup = arc.onpointercancel = arc.onlostpointercapture = release;
  range.oninput = () => {
    const m = range.valueAsNumber;
    select(forced.matches && s.snap && range.matches(":active") ? Math.round(m / 5) * 5 : m);
  };
  range.onkeydown = (e) => {
    if (e.key !== "PageUp" && e.key !== "PageDown") return;
    e.preventDefault();
    select(s.minutes + (e.key === "PageUp" ? 60 : -60));
  };
  hour.onfocus = () => hour.select();
  hour.oninput = () => {
    if (!hour.validity.valid) return;
    const [h, m] = hour.value.split(":").map(Number);
    if (s.minutes !== h * 60 + m) {
      select(h * 60 + m, false);
      active();
    }
  };
  hour.onkeydown = (e) => {
    if (e.key === "Enter" && !e.isComposing && hour.reportValidity()) range.focus();
  };
  $("#snap").onchange = (e) => {
    s.snap = e.target.checked;
    snapLabel();
  };
  function stopMotion() {
    if (reduced.matches) digits.getAnimations({ subtree: true }).forEach((a) => a.cancel());
  }
  reduced.addEventListener("change", stopMotion);
  dlg.addEventListener(
    "close",
    () => {
      clearTimeout(idle);
      reduced.removeEventListener("change", stopMotion);
    },
    { once: true },
  );
  snapLabel();
  select(s.minutes, false);
}
