export const WINDOW_CHROME_STATE = "huhu:window-chrome:state";
export const WINDOW_CHROME_CHANGED = "huhu:window-chrome:changed";
export const WINDOW_CHROME_COLORS = "huhu:window-chrome:colors";
export const WINDOW_CHROME_HEIGHT = 40;
/** 原生窗控叠层不绘底色：底色由页面顶栏与模态 ::backdrop 合成，打开模态时右上角随之暗化。 */
export const WINDOW_CHROME_OVERLAY_COLOR = "#00000000";

export function windowChromeFallback(platform: string) {
  if (platform === "win32") return { left: 0, right: 160 };
  if (platform === "darwin") return { left: 84, right: 0 };
  return { left: 144, right: 144 };
}
