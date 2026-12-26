import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { SettingsSchema, type Settings } from "@huhu/contracts";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

const ZoneBoundary = z.object({ zoneChangedAt: z.iso.datetime().optional() });
export function settingsRevision(settings: Settings): string {
  return createHash("sha256").update(JSON.stringify(settings)).digest("hex");
}

export function publicSettings(settings: Settings) {
  return { ...settings, shortcuts: {}, revision: settingsRevision(settings) };
}

let lastSettings: { file: string; source: string; stamp?: string; settings: Settings } | undefined;

export function readSettingsState(settingsFile: string, source?: string) {
  let raw: unknown;
  try {
    raw = JSON.parse(source ?? readFileSync(settingsFile, "utf8"));
  } catch {
    raw = {};
  }
  const parsed = SettingsSchema.safeParse(raw);
  const settings = parsed.success ? parsed.data : SettingsSchema.parse({});
  const boundary = ZoneBoundary.safeParse(raw);
  return { settings, zoneChangedAt: boundary.success ? boundary.data.zoneChangedAt : undefined };
}

/** 读取 settings.json；缺失或损坏时按默认值（原文件保留）。 */
export function readSettingsFile(settingsFile: string, displayOnly = false): Settings {
  // 调度也读取时区，先比较实际内容，更新操作另走 readSettingsState 实时核对。
  let source: string;
  let stamp: string | undefined;
  try {
    if (displayOnly) {
      const entry = statSync(settingsFile, { bigint: true });
      stamp = [entry.dev, entry.ino, entry.size, entry.mtimeNs, entry.ctimeNs].join("/");
      if (lastSettings?.file === settingsFile && lastSettings.stamp === stamp)
        return structuredClone(lastSettings.settings);
    }
    source = readFileSync(settingsFile, "utf8");
  } catch {
    lastSettings = undefined;
    return SettingsSchema.parse({});
  }
  if (lastSettings?.file !== settingsFile || lastSettings.source !== source) {
    lastSettings = { file: settingsFile, source, settings: readSettingsState(settingsFile, source).settings };
  }
  if (stamp) lastSettings.stamp = stamp;
  return structuredClone(lastSettings.settings);
}

export function readSettingsZoneChangedAt(settingsFile: string): string | undefined {
  return readSettingsState(settingsFile).zoneChangedAt;
}

// 在同一次同步调用中完成版本检查后的落盘，损坏的原件先保留副本。
export function writeStateJson(file: string, value: unknown, now: () => number = Date.now): void {
  mkdirSync(path.dirname(file), { recursive: true });
  if (existsSync(file)) {
    try {
      JSON.parse(readFileSync(file, "utf8"));
    } catch {
      copyFileSync(file, `${file}.corrupt-${now()}`);
    }
  }
  const tmp = `${file}.${randomUUID()}.tmp`;
  try {
    writeFileSync(tmp, JSON.stringify(value, null, 2), { flag: "wx", flush: true, mode: 0o600 });
    renameSync(tmp, file);
  } finally {
    rmSync(tmp, { force: true });
  }
}

export function saveSettings(settingsFile: string, next: Settings, nextBoundary: string | undefined) {
  writeStateJson(settingsFile, { ...next, zoneChangedAt: nextBoundary });
  lastSettings = undefined;
}
