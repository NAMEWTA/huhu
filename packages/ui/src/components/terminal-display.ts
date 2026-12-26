import type { ITerminalOptions } from "@xterm/xterm";

export type DisplayOptions = Pick<
  ITerminalOptions,
  | "cursorBlink"
  | "cursorStyle"
  | "lineHeight"
  | "scrollback"
  | "wordSeparator"
  | "scrollOnUserInput"
  | "rightClickSelectsWord"
  | "fontFamily"
  | "fontSize"
  | "fontWeight"
  | "letterSpacing"
  | "reflowCursorLine"
>;
export const defaultDisplayOptions = {
  cursorBlink: true,
  cursorStyle: "block",
  lineHeight: 1,
  scrollback: 5000,
  scrollOnUserInput: true,
  reflowCursorLine: false,
} satisfies DisplayOptions;

const ANSI = [
  "black",
  "red",
  "green",
  "yellow",
  "blue",
  "magenta",
  "cyan",
  "white",
  "brightBlack",
  "brightRed",
  "brightGreen",
  "brightYellow",
  "brightBlue",
  "brightMagenta",
  "brightCyan",
  "brightWhite",
] as const;

/** xterm 不解析 CSS 变量：从宿主元素读出--term-* 与 --terminal-font 的具体值。 */
export function readTheme(el: HTMLElement): { theme: Record<string, string>; fontFamily: string; fontSize: number } {
  const cs = getComputedStyle(el);
  const v = (name: string) => cs.getPropertyValue(`--${name}`).trim();
  const theme: Record<string, string> = {
    background: v("term-bg"),
    foreground: v("term-fg"),
    cursor: v("term-cursor"),
    selectionBackground: v("term-selection"),
  };
  ANSI.forEach((name, i) => (theme[name] = v(`term-ansi-${i}`)));
  return { theme, fontFamily: v("terminal-font") || "monospace", fontSize: Number.parseFloat(cs.fontSize) || 13 };
}
