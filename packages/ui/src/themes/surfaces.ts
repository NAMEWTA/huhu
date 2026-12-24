import type { ModeTokens } from "./schema.js";

/** 语义状态色可以复用；中性色阶由各品牌独立定义。 */
export const lightStatus = {
  accentFg: "#ffffff",
  success: "#287653",
  warning: "#935b0e",
  danger: "#ac342e",
  info: "#365f9a",
};
export const darkStatus = {
  success: "#87d6ab",
  warning: "#f2c481",
  danger: "#ffa9a0",
  info: "#a1c7ff",
};
export const lightStateColors = {
  "success-bg": "#e8f4ec",
  "warning-bg": "#fff2d8",
  "danger-bg": "#fceceb",
  "info-bg": "#eaf1fb",
  "rail-dot": "#b64f0b",
  "glint-warm": "#efac86",
  "glint-cool": "#9a95ed",
};
export const darkStateColors = {
  "success-bg": "#203b31",
  "warning-bg": "#433423",
  "danger-bg": "#4a292a",
  "info-bg": "#25344b",
  "rail-dot": "#ffad67",
  "glint-warm": "#ffbf96",
  "glint-cool": "#9baeff",
};

export const lightElevation: ModeTokens["elevation"] = {
  card: "0 1px 2px #16161008, 0 3px 9px #16161003",
  popover: "0 2px 4px #00000008, 0 10px 28px #00000018",
  dialog: "0 6px 14px #0000000b, 0 22px 74px #00000023",
};

export const darkElevation: ModeTokens["elevation"] = {
  card: "inset 0 1px 0 #ffffff0f, 0 1px 2px #0002",
  popover: "inset 0 1px 0 #ffffff0f, 0 2px 5px #0003, 0 14px 36px #0005",
  dialog: "0 16px 60px #0007",
};
