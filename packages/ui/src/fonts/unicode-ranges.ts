export type FontUnicodeInterval = [start: number, end: number];

/** Be exact rather than growing a font face's Unicode coverage. */
export function fontRangeUnion(value: string): FontUnicodeInterval[] {
  const intervals = value
    .split(",")
    .map((range): FontUnicodeInterval => {
      const match = /^U\+([0-9a-f]{1,6}(?:\?{1,5})?|\?{1,6})(?:-([0-9a-f]{1,6}))?$/i.exec(range.trim());
      if (!match) throw new Error("Invalid font Unicode range: " + range);
      const pattern = match[1]!;
      if (pattern.includes("?") && match[2]) throw new Error("Invalid wildcard Unicode range");
      const start = parseInt(pattern.replaceAll("?", "0"), 16);
      const end = parseInt(match[2] ?? pattern.replaceAll("?", "f"), 16);
      if (start > end || end > 0x10ffff) throw new Error("Font Unicode range outside Unicode");
      return [start, end];
    })
    .sort((a, b) => a[0] - b[0]);
  const union: FontUnicodeInterval[] = [];
  for (const [start, end] of intervals) {
    const prior = union.at(-1);
    if (prior && start <= prior[1] + 1) prior[1] = Math.max(prior[1], end);
    else union.push([start, end]);
  }
  return union;
}

export function canonicalFontRanges(value: string): string {
  return fontRangeUnion(value)
    .map(([start, end]) => `U+${start.toString(16)}${end === start ? "" : `-${end.toString(16)}`}`)
    .join(",");
}

/** Decode consecutive Unicode intervals from nonnegative start deltas and inclusive lengths.
 * The build compiler packs a sorted union for each distinct Fontsource face independently.
 */
export function decodeFontRanges(packed: string): string {
  const bytes = atob(packed);
  if (!bytes.length) throw new Error("Missing Unicode font ranges");
  let offset = 0;
  let previous = -1;
  const ranges: string[] = [];
  const number = () => {
    let value = 0;
    for (let shift = 0; shift <= 21; shift += 7) {
      if (offset >= bytes.length) throw new Error("Truncated Unicode font ranges");
      const byte = bytes.charCodeAt(offset++);
      value += (byte & 127) * 2 ** shift;
      if (!(byte & 128)) return value;
    }
    throw new Error("Invalid Unicode font ranges");
  };
  while (offset < bytes.length) {
    const start = previous + 1 + number();
    const end = start + number();
    if (end > 0x10ffff) throw new Error("Unicode font range is outside Unicode");
    ranges.push(`U+${start.toString(16)}${end === start ? "" : `-${end.toString(16)}`}`);
    previous = end;
  }
  return ranges.join(",");
}
