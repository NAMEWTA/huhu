import type { AppearanceDensity, Settings } from "@huhu/contracts";
import { createContext, useContext } from "react";

export interface SettingsData {
  s: Settings;
  update(patch: Record<string, unknown>): Promise<boolean>;
  updateAppearance(patch: Partial<Settings["appearance"]>): Promise<boolean>;
  previewAppearance(key: AppearanceRange, value: number): void;
  cancelAppearancePreview(key: AppearanceRange): void;
  densitySave: DensitySave | null;
}
export type AppearanceRange = "fontSize" | "navWidth";
export type DensitySave =
  | { phase: "pending"; value: AppearanceDensity }
  | { phase: "saved" }
  | { phase: "error"; message: string };

export const SettingsDataContext = createContext<SettingsData | null>(null);
/** 系统设置页读取当前设置与保存函数（插件设置页各自管理自己的存储，不使用它）。 */
export function useSettingsData(): SettingsData {
  const v = useContext(SettingsDataContext);
  if (!v) throw new Error("useSettingsData 只能在设置模块内使用");
  return v;
}
