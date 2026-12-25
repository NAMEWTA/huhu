// Only the exact synthetic Native layout evidence after the same successful
// physical assertion sample. The subsequent bounded renderer reading is
// explicitly separate; no raw attachment, path, string, screenshot or UA.
export function nativeShortcutReadback(result, expectedLeading) {
  if (expectedLeading !== 1.45 && expectedLeading !== 1.54) return null;
  const a = Array.isArray(result?.attachments)
    ? result.attachments.filter((x) => x?.name === "B13-native-shortcut-layout-readback")
    : [];
  if (
    a.length !== 1 ||
    a[0].contentType !== "application/json" ||
    typeof a[0].body !== "string" ||
    a[0].body.length > 8192 ||
    !/^[A-Za-z0-9+/]*={0,2}$/.test(a[0].body)
  )
    return null;
  const exact = (v, keys) =>
    v !== null && typeof v === "object" && !Array.isArray(v) &&
    Object.keys(v).length === keys.length && keys.every((k) => Object.hasOwn(v, k));
  const num = (v, min, max) => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
  const int = (v, min, max) => Number.isInteger(v) && num(v, min, max);
  const dimensions = (v, min = 1, max = 8192) =>
    Array.isArray(v) && v.length === 2 && v.every((n) => num(n, min, max));
  const screen = (v) => Array.isArray(v) && v.length === 2 && v.every((n) => int(n, 1, 16384));
  const font = (x) =>
    exact(x, ["box", "size", "leading", "family"]) &&
    dimensions(x.box) && num(x.size, 6, 128) && num(x.leading, 6, 256) &&
    Math.abs(x.leading / x.size - expectedLeading) < 0.005 &&
    ["noto-sc", "other"].includes(x.family);
  try {
    const bytes = Buffer.from(a[0].body, "base64");
    if (bytes.toString("base64") !== a[0].body) return null;
    const x = JSON.parse(bytes.toString("utf8"));
    if (
      !exact(x, ["protocol", "runtime", "afterPhysicalAssertions", "separateRendererSample", "priorSampleLeading", "layout"]) ||
      x.protocol !== 1 || x.afterPhysicalAssertions !== true || x.separateRendererSample !== true ||
      !Array.isArray(x.priorSampleLeading) || x.priorSampleLeading.length !== 3 ||
      !x.priorSampleLeading.every((v) => v === (expectedLeading === 1.45)) ||
      !exact(x.runtime, ["electron", "chromium"]) || x.runtime.electron !== "44.9.1" ||
      typeof x.runtime.chromium !== "string" || !/^\d{1,3}\.\d{1,4}\.\d{1,8}\.\d{1,8}$/.test(x.runtime.chromium)
    ) return null;
    const y = x.layout, states = ["unloaded", "loading", "loaded", "error"];
    if (
      !exact(y, ["viewport", "display", "dpr", "scale", "fontStatus", "notoFaces", "card", "shortcuts"]) ||
      !screen(y.viewport) || !screen(y.display) || !num(y.dpr, 0.5, 8) || !num(y.scale, 0.5, 8) ||
      !["loaded", "loading"].includes(y.fontStatus) ||
      !exact(y.notoFaces, states) || !states.every((k) => int(y.notoFaces[k], 0, 4096)) ||
      !dimensions(y.card) || !Array.isArray(y.shortcuts) || y.shortcuts.length !== 3
    ) return null;
    for (const row of y.shortcuts) {
      if (!exact(row, ["button", "caption", "target"]) || !dimensions(row.button, 44) ||
          !font(row.caption) || !font(row.target) || row.target.size <= row.caption.size ||
          row.caption.box[0] > row.button[0] || row.caption.box[1] > row.button[1] ||
          row.target.box[0] > row.button[0] || row.target.box[1] > row.button[1] ||
          row.button[0] > y.card[0] || row.button[1] > y.card[1]) return null;
    }
    // Font family is a computed category, not a proven actual glyph face.
    // A subsequent read cannot substitute for the prior physical gate sample.
    return {
      protocol: 1,
      runtime: x.runtime,
      afterPhysicalAssertions: true,
      priorSampleLeading: x.priorSampleLeading,
      separateRendererSample: true,
      computedFontCategoryOnly: true,
      layout: y,
    };
  } catch {
    return null;
  }
}
