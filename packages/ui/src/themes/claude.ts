import type { ThemeDefinition } from "./schema.js";
import { darkElevation, darkStates, darkSurface, lightElevation, lightStates, lightSurface } from "./surfaces.js";

const CJK = '"Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei"';
const UI = `"Inter Variable", ${CJK}, system-ui, sans-serif`;
const tags: ThemeDefinition["modes"]["light"]["core"]["tags"] = ["#e8a55a", "#d97a9a", "#5db872", "#8e6fc4", "#5b8fd1", "#d4a017", "#5db8a6", "#8a6a4a"];

export const claude: ThemeDefinition = {
  id: "claude",
  name: "Claude",
  description: "暖米色功能栏与陶土色主按钮",
  reference: "design-refs/claude/DESIGN.md",
  fonts: { ui: UI, display: UI, mono: '"JetBrains Mono Variable", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', label: UI },
  type: { titleWeight: 600, titleTracking: "0", bodyLeading: 1.5, strongWeight: 600, labelTransform: "none", labelTracking: "0" },
  shape: { control: "7px", card: "15px", popover: "13px", badge: "5px", buttonPrimary: "999px", pressTransform: "none", focusHalo: "none" },
  modes: {
    light: {
      core: {
        ...lightSurface,
        bg: "#fcfcfa",
        sidebar: "#f6f6f3",
        railBase: "#f5f0e8",
        chrome: "#fafaf8",
        text: "#242421",
        muted: "#63645f",
        line: "#e6e6e1",
        accent: "#984226",
        accentStrong: "#a9583e",
        focus: "#a34a2e",
        link: "#984226",
        tags,
      },
      elevation: lightElevation,
      chromeBackdrop: "none",
      launchBackdrop: "#faf9f5",
      overrides: {
        ...lightStates,
        "accent-soft": "#faeee8",
        "selection": "#f7e5db",
      },
    },
    dark: {
      core: {
        ...darkSurface,
        bg: "#1b1c1b",
        sidebar: "#171817",
        railBase: "#241f1c",
        chrome: "#1d1e1d",
        text: "#f2f2ef",
        muted: "#b6b6af",
        line: "#373935",
        accent: "#f3ab8d",
        accentStrong: "#e9a184",
        focus: "#f5af90",
        panel: "#232422",
        elevated: "#292a28",
        accentFg: "#1b1c1b",
        link: "#f3ab8d",
        tags,
      },
      elevation: darkElevation,
      chromeBackdrop: "none",
      launchBackdrop: "#181715",
      overrides: {
        ...darkStates,
        "accent-soft": "#3e2d26",
        "selection": "#473228",
      },
    },
  },
};
