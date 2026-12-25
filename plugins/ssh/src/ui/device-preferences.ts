import { useSyncExternalStore } from "react";
import { z } from "zod";
import { AuthKind } from "../shared/host-auth.js";
import { validTerminalPattern } from "@huhu/ui";

export const terminalLineHeights = { normal: 1, roomy: 1.25 } as const;
export const terminalScrollbackChoices = [1000, 5000, 10000] as const;
export const fileColumnDefaults = { name: 200, size: 88, mtime: 160, mode: 96 };
export type FileColumn = keyof typeof fileColumnDefaults;
export const fileColumnLimits = { min: 64, max: 640 };
export const defaultConnectionPanelWidth = 350;

export function connectionPanelLayout(available: number, preferred = defaultConnectionPanelWidth) {
  const min = 220;
  const max = Math.max(min, Math.min(560, available - 320));
  return { narrow: available < 600, min, max, width: Math.max(min, Math.min(max, preferred)) };
}

const fileColumn = z.enum(["name", "size", "mtime", "mode"]);
export const maxHighlightRules = 16;
const highlightRule = z
  .object({
    id: z.uuid(),
    pattern: z.string().max(160),
    mode: z.enum(["literal", "regex"]),
    enabled: z.boolean(),
  })
  .refine(validTerminalPattern, "高亮规则为空或正则表达式无效");

const schema = z.object({
  tabs: z.enum(["top", "left"]),
  paneTools: z.enum(["top", "bottom", "hidden"]),
  paneToolSize: z.enum(["small", "medium", "large"]),
  paneToolOrder: z.enum(["files-first", "monitor-first"]),
  paneToolsMovable: z.boolean(),
  groupVerticalTabs: z.boolean(),
  collapseVerticalGroups: z.boolean(),
  restoreWorkspace: z.boolean(),
  fontSize: z.number().int().min(9).max(28),
  font: z.enum(["theme", "jetbrains", "system"]),
  terminalLineHeight: z.enum(["normal", "roomy"]),
  terminalCursor: z.enum(["block", "bar", "underline"]),
  terminalCursorBlink: z.boolean(),
  terminalScrollback: z.literal(terminalScrollbackChoices),
  terminalWordSeparator: z
    .string()
    .max(100)
    .regex(/^[^\p{Cc}]*$/u),
  terminalLinkActivation: z.boolean(),
  terminalCopyOnSelect: z.boolean(),
  terminalRightClickWord: z.boolean(),
  terminalScrollOnInput: z.boolean(),
  terminalHighlightRules: z.array(highlightRule).max(maxHighlightRules),
  terminalCompletion: z.boolean(),
  terminalBellNotice: z.boolean(),
  defaultAuthKind: AuthKind,
  showDotFiles: z.boolean(),
  fileSort: z.enum(["name", "modified", "size"]),
  remoteOnLeft: z.boolean(),
  fileOpenMode: z.enum(["tab", "window"]),
  showPaneFiles: z.boolean(),
  paneFilePosition: z.enum(["below", "left", "right"]),
  showFileTree: z.boolean(),
  hiddenFileColumns: z.array(z.enum(["size", "mtime", "mode"])),
  fileColumnWidths: z.partialRecord(fileColumn, z.int().min(fileColumnLimits.min).max(fileColumnLimits.max)),
  downloadDirectory: z
    .string()
    .max(4096)
    .regex(/^(?:$|\/(?!\/)[^\p{Cc}]*|[A-Za-z]:[\\/][^\p{Cc}]*)$/u),
  initialRemoteDirectory: z
    .string()
    .max(4096)
    .regex(/^(?:$|\/[^\p{Cc}]*)$/u),
  followShellDirectory: z.boolean(),
  followFileDirectory: z.boolean(),
});
export type DevicePreferences = z.infer<typeof schema>;
export const deviceDefaults: DevicePreferences = {
  tabs: "top",
  paneTools: "top",
  paneToolSize: "small",
  paneToolOrder: "files-first",
  paneToolsMovable: true,
  groupVerticalTabs: false,
  collapseVerticalGroups: false,
  restoreWorkspace: false,
  fontSize: 13,
  font: "theme",
  terminalLineHeight: "normal",
  terminalCursor: "block",
  terminalCursorBlink: true,
  terminalScrollback: 5000,
  terminalWordSeparator: " ()[]{}',\"`",
  terminalLinkActivation: true,
  terminalCopyOnSelect: false,
  terminalRightClickWord: false,
  terminalScrollOnInput: true,
  terminalHighlightRules: [],
  terminalCompletion: false,
  terminalBellNotice: false,
  defaultAuthKind: "password",
  showDotFiles: true,
  fileSort: "name",
  remoteOnLeft: false,
  fileOpenMode: "tab",
  showPaneFiles: false,
  paneFilePosition: "below",
  showFileTree: false,
  hiddenFileColumns: [],
  fileColumnWidths: {},
  downloadDirectory: "",
  initialRemoteDirectory: "",
  followShellDirectory: true,
  followFileDirectory: false,
};

const KEY = "huhu.ssh.device-preferences.v1";
const EVENT = "huhu:ssh-device-preferences";
let raw: string | null | undefined;
let snapshot = deviceDefaults;

// These validators are pure schemas, not cached device values. Construct them only when
// there is an actual stored record to validate, not on a fresh/default installation.
const createStoredSchema = () => schema.partial();
const createLegacyHighlightSchema = () => z.string().trim().min(1).max(80);
let storedSchema: ReturnType<typeof createStoredSchema> | undefined;
let legacyHighlightSchema: ReturnType<typeof createLegacyHighlightSchema> | undefined;

function read(): DevicePreferences {
  try {
    const next = window.localStorage.getItem(KEY);
    if (next !== raw) {
      raw = next;
      if (next === null) {
        snapshot = deviceDefaults;
        return snapshot;
      }
      const stored = JSON.parse(next);
      const preferences = (storedSchema ??= createStoredSchema()).parse(stored);
      const legacy = (legacyHighlightSchema ??= createLegacyHighlightSchema()).safeParse(stored.terminalHighlight);
      const migrated =
        legacy.success && preferences.terminalHighlightRules === undefined
          ? {
              terminalHighlightRules: [
                {
                  id: "00000000-0000-4000-8000-000000000001",
                  pattern: legacy.data,
                  mode: "literal" as const,
                  enabled: true,
                },
              ],
            }
          : {};
      snapshot = schema.parse({ ...deviceDefaults, ...preferences, ...migrated });
    }
  } catch {
    snapshot = deviceDefaults;
  }
  return snapshot;
}

function subscribe(changed: () => void) {
  const storage = (event: StorageEvent) => {
    if (event.key === KEY || event.key === null) changed();
  };
  window.addEventListener("storage", storage);
  window.addEventListener(EVENT, changed);
  return () => {
    window.removeEventListener("storage", storage);
    window.removeEventListener(EVENT, changed);
  };
}

export function useDevicePreferences() {
  return useSyncExternalStore(subscribe, read, () => deviceDefaults);
}

export function saveDevicePreferences(patch: Partial<DevicePreferences>) {
  const next = schema.parse({ ...read(), ...patch });
  window.localStorage.setItem(KEY, JSON.stringify(next));
  window.dispatchEvent(new Event(EVENT));
  return next;
}

export function saveFileColumnWidth(column: FileColumn, width: number) {
  return saveDevicePreferences({ fileColumnWidths: { ...read().fileColumnWidths, [column]: width } });
}

export function lastWorkspace(vaultId: string) {
  try {
    return window.localStorage.getItem(`${KEY}.workspace.${vaultId}`) ?? "";
  } catch {
    return "";
  }
}

export function rememberWorkspace(vaultId: string, runId: string) {
  try {
    const key = `${KEY}.workspace.${vaultId}`;
    if (runId) window.localStorage.setItem(key, runId);
    else window.localStorage.removeItem(key);
  } catch {
    // The open workspace remains usable when local preferences cannot be written.
  }
}
