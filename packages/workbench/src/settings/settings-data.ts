import type { AppearanceDensity, Settings } from "@huhu/contracts";
import { createContext, useContext } from "react";
import type { QueryClient } from "@tanstack/react-query";
import { queryKey } from "../engine-client/query.js";

export type RangeSetting = "fontSize" | "navWidth" | "editorFontSize";
export interface RangeWriteReceipt {
  saved: boolean;
  owner: object;
  sequence: number;
}

export interface SettingsData {
  s: Settings;
  update(patch: Record<string, unknown>): Promise<boolean>;
  updateAppearance(patch: Partial<Settings["appearance"]>): Promise<boolean>;
  previewAppearance(key: AppearanceRange, value: number): void;
  cancelAppearancePreview(key: AppearanceRange): void;
  densitySave: DensitySave | null;
  /** The existing serialized writer and its latest actual query-cache publication. */
  rangeWrites?: {
    owner: object;
    commit(field: RangeSetting, value: number): Promise<RangeWriteReceipt>;
    publication?: { sequence: number; settings: Settings };
  };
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

export function requireRangeWrites(data: SettingsData): NonNullable<SettingsData["rangeWrites"]> {
  if (!data.rangeWrites) throw new Error("Range settings must use the real SettingsModule writer");
  return data.rangeWrites;
}

// A page can be hidden while its update waits for an earlier settings write.
// Observe the original query through dispatch so a rapid regrant cannot revive the old choice.
export function watchStorageAccess(qc: QueryClient, vaultId: string) {
  const cache = qc.getQueryCache();
  const info = cache.find<{ readOnly: boolean }>({ queryKey: queryKey(vaultId, "vault.info", {}), exact: true });
  const writable = () => info?.state.status === "success" && info.state.data?.readOnly === false;
  let revoked = !writable();
  const stop = cache.subscribe(({ query, type }) => {
    if (query === info && (type === "removed" || !writable())) revoked = true;
  });
  return () => {
    stop();
    return !revoked;
  };
}
