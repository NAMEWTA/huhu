import type { ThemeDefinition } from "./schema.js";
import { darkElevation, darkStates, darkSurface, lightElevation, lightStates, lightSurface } from "./surfaces.js";

const CJK = '"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC"';
const UI = `"Geist Variable", ${CJK}, system-ui, sans-serif`;
const MONO = '"Geist Mono Variable", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const tags: ThemeDefinition["modes"]["light"]["core"]["tags"] = ["#f5a623", "#ff0080", "#29bc9b", "#7928ca", "#0070f3", "#f9cb28", "#50e3c2", "#ab570a"];

export const vercel: ThemeDefinition = {
  id: "vercel",
  name: "Vercel",
  description: "中性灰功能栏与高对比度主按钮",
  reference: "design-refs/vercel/DESIGN.md",
  fonts: { ui: UI, display: UI, mono: MONO, label: MONO },
  type: { titleWeight: 600, titleTracking: "0", bodyLeading: 1.5, strongWeight: 600, labelTransform: "none", labelTracking: "0" },
  shape: { control: "6px", card: "9px", popover: "13px", badge: "5px", buttonPrimary: "6px", pressTransform: "none", focusHalo: "none" },
  modes: {
    light: {
      core: {
        ...lightSurface,
        bg: "#ffffff",
        sidebar: "#fafafa",
        railBase: "#f7f7f7",
        chrome: "#ffffff",
        text: "#151515",
        muted: "#606060",
        line: "#e6e6e6",
        accent: "#151515",
        accentStrong: "#171717",
        focus: "#151515",
        link: "#151515",
        tags,
      },
      elevation: lightElevation,
      chromeBackdrop: "none",
      launchBackdrop:
        "radial-gradient(60% 50% at 20% 10%, rgba(0, 124, 240, 0.18), transparent), radial-gradient(50% 50% at 80% 20%, rgba(121, 40, 202, 0.16), transparent), radial-gradient(60% 50% at 50% 100%, rgba(255, 77, 77, 0.14), transparent), #fafafa",
      overrides: {
        ...lightStates,
        "accent-soft": "#f1f1ee",
        "selection": "#e9e9e5",
        "accent-hover": "#363636",
        "accent-pressed": "#484848",
      },
    },
    dark: {
      core: {
        ...darkSurface,
        bg: "#090909",
        sidebar: "#0f0f0f",
        railBase: "#161616",
        chrome: "#0b0b0b",
        text: "#ededed",
        muted: "#b7b7b7",
        line: "#303030",
        accent: "#ededed",
        accentStrong: "#ededed",
        focus: "#ededed",
        panel: "#121212",
        elevated: "#202020",
        accentFg: "#090909",
        link: "#ededed",
        tags,
      },
      elevation: darkElevation,
      chromeBackdrop: "none",
      launchBackdrop:
        "radial-gradient(60% 50% at 20% 10%, rgba(0, 124, 240, 0.22), transparent), radial-gradient(50% 50% at 80% 20%, rgba(121, 40, 202, 0.2), transparent), radial-gradient(60% 50% at 50% 100%, rgba(255, 77, 77, 0.16), transparent), #0a0a0a",
      overrides: {
        ...darkStates,
        "accent-soft": "#30312f",
        "selection": "#41433e",
        "accent-hover": "#d7d7d7",
        "accent-pressed": "#bebebe",
      },
    },
  },
};
