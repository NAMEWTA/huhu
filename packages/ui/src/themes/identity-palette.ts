// Light/dark identity pairs sampled from the confirmed Home CLI workbench prototype.
const identityPalette = [
  ["靛蓝", "#385ca0", "#94b7ff"],
  ["紫藤", "#805498", "#d2a6ee"],
  ["赭石", "#856020", "#e4bf72"],
  ["青绿", "#237365", "#78cbbb"],
  ["莓红", "#9b4868", "#eb9dbb"],
  ["松绿", "#537332", "#accb82"],
  ["陶橙", "#a45134", "#efa588"],
  ["石青", "#367084", "#80c3d6"],
] as const;

export function identityColor(slot: number): readonly [string, string, string] {
  const preset = identityPalette[slot];
  if (preset) return preset;
  const hue = ((slot - identityPalette.length) * 137.508 + 24) % 360;
  return [`色号 ${slot + 1}`, `hsl(${hue} 52% 33%)`, `hsl(${hue} 59% 73%)`];
}
