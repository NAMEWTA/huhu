import type { ThemeDefinition } from "./schema.js";
import { darkElevation, darkStates, darkSurface, lightElevation, lightStates, lightSurface } from "./surfaces.js";

const CJK = '"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC"';
const UI = `"Inter Variable", ${CJK}, system-ui, sans-serif`;
const tags: ThemeDefinition["modes"]["light"]["core"]["tags"] = ["#dd5b00", "#ff64c8", "#1aae39", "#7b3ff2", "#0075de", "#f5d75e", "#2a9d99", "#523410"];

export const notion: ThemeDefinition = {
  id: "notion",
  name: "Notion",
  description: "淡紫灰功能栏与紫色主按钮",
  reference: "design-refs/notion/DESIGN.md",
  fonts: { ui: UI, display: UI, mono: '"JetBrains Mono Variable", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', label: UI },
  type: { titleWeight: 600, titleTracking: "0", bodyLeading: 1.5, strongWeight: 600, labelTransform: "none", labelTracking: "0" },
  shape: { control: "5px", card: "8px", popover: "13px", badge: "5px", buttonPrimary: "5px", pressTransform: "none", focusHalo: "none" },
  modes: {
    light: {
      core: {
        ...lightSurface,
        bg: "#ffffff",
        sidebar: "#f7f7f5",
        railBase: "#f4f2f8",
        chrome: "#fafaf8",
        text: "#37352f",
        muted: "#655f71",
        line: "#e9e8e5",
        accent: "#6a559b",
        accentStrong: "#6745a3",
        focus: "#6a559b",
        link: "#6a559b",
        tags,
      },
      elevation: lightElevation,
      chromeBackdrop: "none",
      launchBackdrop: "#ffffff",
      overrides: {
        ...lightStates,
        "accent-soft": "#f1edfb",
        "selection": "#f1edfb",
        "tag-1-bg": "#ffe8d4",
        "tag-2-bg": "#fde0ec",
        "tag-3-bg": "#d9f3e1",
        "tag-4-bg": "#e6e0f5",
        "tag-5-bg": "#dcecfa",
        "tag-6-bg": "#fef7d6",
        "tag-7-bg": "#d9f3e1",
        "tag-8-bg": "#f8f5e8",
      },
    },
    dark: {
      core: {
        ...darkSurface,
        bg: "#1b1a1e",
        sidebar: "#171817",
        railBase: "#231f2b",
        chrome: "#1f1e23",
        text: "#f2f0f6",
        muted: "#bdb6cc",
        line: "#39363f",
        accent: "#cebbff",
        accentStrong: "#c1a4f4",
        focus: "#cebbff",
        panel: "#25232a",
        elevated: "#2e2a34",
        accentFg: "#1b1a1e",
        link: "#cebbff",
        tags,
      },
      elevation: darkElevation,
      chromeBackdrop: "none",
      launchBackdrop: "#0a1530",
      overrides: {
        ...darkStates,
        "accent-soft": "#362f47",
        "selection": "#362f47",
      },
    },
  },
};
