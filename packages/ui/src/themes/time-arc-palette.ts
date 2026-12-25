import type { CSSProperties } from "react";

// Shared across themes only inside the illustrated sky. Sampled from the accepted
// four B2 states; the surrounding field continues to use its workbench palette.
type SkyPaint = CSSProperties & { [token: `--arc-${string}`]: string };
const spectrum = {
  "--arc-ink": "#f7f8f8",
  "--arc-spectrum-start": "#9882ff",
  "--arc-spectrum-orchid": "#de9aff",
  "--arc-spectrum-dawn": "#ffa9ab",
  "--arc-spectrum-noon": "#fff5c5",
  "--arc-spectrum-dusk": "#ffc297",
  "--arc-spectrum-mist": "#c6a4ff",
  "--arc-spectrum-end": "#879cff",
} as const;

function paint(dome: string, dusk: string, rim: string, soft: string, tint: string, light: string): SkyPaint {
  return {
    ...spectrum,
    "--arc-dome": dome,
    "--arc-dusk": dusk,
    "--arc-rim": rim,
    "--arc-soft": soft,
    "--arc-phase": tint,
    "--arc-light": light,
  };
}
export const timeArcPaint = {
  morning: paint("#1c2023", "#2c2425", "#ff8b501a", "#c4c7cb", "#ffbe82", "#fff3ba"),
  day: paint("#142b37", "#234755", "#93dfed2b", "#c4d9df", "#ffdc8b", "#fff8cd"),
  evening: paint("#261e2c", "#48283c", "#ff81503b", "#dec7d4", "#ffad87", "#ffe6ad"),
  night: paint("#141b2c", "#1e2a44", "#8f8fff24", "#c0c9de", "#becdff", "#e1ebff"),
} as const;
