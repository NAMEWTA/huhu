import type { ThemeDefinition } from "./schema.js";
import { darkElevation, darkStates, darkSurface, lightElevation, lightStates, lightSurface } from "./surfaces.js";

const CJK = '"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC"';
const UI = `-apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter Variable", ${CJK}, sans-serif`;

export const apple: ThemeDefinition = {
  id: "apple",
  name: "Apple",
  description: "雾蓝色功能栏与蓝色主按钮",
  reference: "design-refs/apple/DESIGN.md",
  fonts: { ui: UI, display: UI, mono: 'ui-monospace, "SF Mono", "JetBrains Mono Variable", Menlo, Consolas, monospace', label: UI },
  type: { titleWeight: 600, titleTracking: "0", bodyLeading: 1.5, strongWeight: 600, labelTransform: "none", labelTracking: "0" },
  shape: { control: "8px", card: "14px", popover: "13px", badge: "5px", buttonPrimary: "999px", pressTransform: "none", focusHalo: "none" },
  modes: {
    light: {
      core: {
        ...lightSurface,
        bg: "#f6f7fa",
        sidebar: "#eeeff3",
        railBase: "#edf2fa",
        chrome: "#f5f6f9",
        text: "#1a1d23",
        muted: "#566175",
        line: "#dee2e9",
        accent: "#135fb7",
        accentStrong: "#0860cd",
        focus: "#135fb7",
        info: "#135fb7",
        link: "#135fb7",
        tags: ["#ff9500", "#ff2d55", "#34c759", "#af52de", "#007aff", "#ffcc00", "#5ac8fa", "#a2845e"],
      },
      elevation: lightElevation,
      chromeBackdrop: "saturate(180%) blur(20px)",
      launchBackdrop: "#f5f5f7",
      overrides: {
        ...lightStates,
        "accent-soft": "#eaf1fb",
        "selection": "#eaf1fb",
      },
    },
    dark: {
      core: {
        ...darkSurface,
        bg: "#15161a",
        sidebar: "#1b1c20",
        railBase: "#1b2230",
        chrome: "#1c1d20",
        text: "#f1f4fb",
        muted: "#b3bfd3",
        line: "#383d48",
        accent: "#a1c7ff",
        accentStrong: "#75afff",
        focus: "#a1c7ff",
        panel: "#23252b",
        elevated: "#292d36",
        accentFg: "#15161a",
        link: "#a1c7ff",
        tags: ["#ff9f0a", "#ff375f", "#30d158", "#bf5af2", "#0a84ff", "#ffd60a", "#64d2ff", "#ac8e68"],
      },
      elevation: darkElevation,
      chromeBackdrop: "saturate(180%) blur(20px)",
      launchBackdrop: "#000000",
      overrides: {
        ...darkStates,
        "accent-soft": "#25344b",
        "selection": "#25344b",
      },
    },
  },
};
