import { Select, Button, SettingsGroup, SettingsRow } from "@huhu/ui";
import { type TerminalViewProps } from "@huhu/ui/terminal";
import { useSyncExternalStore } from "react";
import { z } from "zod";

const font = z.enum(["system", "monospace", "Cascadia Code", "JetBrains Mono", "Iosevka"]);
const values = z.object({
  font: font.default("system"),
  size: z.int().min(10).max(26).default(13),
  weight: z.enum(["normal", "bold"]).default("normal"),
  line: z.number().min(1).max(1.6).default(1),
  spacing: z.int().min(0).max(4).default(0),
  scrollback: z.int().min(1000).max(50_000).default(5000),
  bell: z.boolean().default(false),
});
type Preferences = z.infer<typeof values>;
const key = "huhu.homecli.terminal-display";
const changed = "huhu:homecli-terminal-display";
const initial = values.parse({});
let cached: { raw: string | null; value: Preferences } = { raw: null, value: initial };

function read() {
  if (typeof localStorage === "undefined") return initial;
  try {
    const raw = localStorage.getItem(key);
    if (raw !== cached.raw) {
      const result = values.safeParse(raw ? JSON.parse(raw) : {});
      cached = { raw, value: result.success ? result.data : initial };
    }
    return cached.value;
  } catch {
    return initial;
  }
}
function subscribe(notify: () => void) {
  window.addEventListener(changed, notify);
  window.addEventListener("storage", notify);
  return () => {
    window.removeEventListener(changed, notify);
    window.removeEventListener("storage", notify);
  };
}
function save(partial: Partial<Preferences>) {
  const result = values.safeParse({ ...read(), ...partial });
  if (!result.success) return;
  try {
    localStorage.setItem(key, JSON.stringify(result.data));
  } catch {
    return;
  }
  window.dispatchEvent(new Event(changed));
}
export function useTerminalPreferences() {
  return useSyncExternalStore(subscribe, read, () => initial);
}
export function terminalDisplay(preferences: Preferences): NonNullable<TerminalViewProps["displayOptions"]> {
  const fontFamily =
    preferences.font === "system"
      ? undefined
      : preferences.font === "JetBrains Mono"
        ? '"JetBrains Mono Variable", "JetBrains Mono", monospace'
        : preferences.font === "monospace"
          ? "monospace"
          : `"${preferences.font}", monospace`;
  return {
    lineHeight: preferences.line,
    letterSpacing: preferences.spacing,
    scrollback: preferences.scrollback,
    fontWeight: preferences.weight,
    ...(fontFamily !== undefined && { fontFamily }),
    ...(preferences.size !== initial.size && { fontSize: preferences.size }),
  };
}

export function TerminalPreferences({ onNavigate }: { onNavigate?(module: string, section?: string): void }) {
  const preferences = useTerminalPreferences();
  return (
    <SettingsGroup title="终端显示" aria-label="终端显示">
      <SettingsRow label title="等宽字体">
        <Select
          value={preferences.font}
          onChange={(event) => {
            const choice = font.safeParse(event.target.value);
            if (choice.success) save({ font: choice.data });
          }}
        >
          <option value="system">使用工作台字体</option>
          {font.options.slice(1).map((family) => (
            <option key={family}>{family}</option>
          ))}
        </Select>
      </SettingsRow>
      <SettingsRow label title="字号">
        <input
          type="range"
          min={10}
          max={26}
          value={preferences.size}
          onChange={(event) => save({ size: event.target.valueAsNumber })}
        />
      </SettingsRow>
      <SettingsRow label title="字重">
        <Select
          value={preferences.weight}
          onChange={(event) => save({ weight: event.target.value === "bold" ? "bold" : "normal" })}
        >
          <option value="normal">常规</option>
          <option value="bold">粗体</option>
        </Select>
      </SettingsRow>
      <SettingsRow label title="行高">
        <input
          type="range"
          min={1}
          max={1.6}
          step={0.1}
          value={preferences.line}
          onChange={(event) => save({ line: event.target.valueAsNumber })}
        />
      </SettingsRow>
      <SettingsRow label title="字符间距">
        <input
          type="range"
          min={0}
          max={4}
          value={preferences.spacing}
          onChange={(event) => save({ spacing: event.target.valueAsNumber })}
        />
      </SettingsRow>
      <SettingsRow label title="回滚行数">
        <input
          type="range"
          min={1000}
          max={50_000}
          step={1000}
          value={preferences.scrollback}
          onChange={(event) => save({ scrollback: event.target.valueAsNumber })}
        />
      </SettingsRow>
      <SettingsRow label title="显示终端响铃提示">
        <input type="checkbox" checked={preferences.bell} onChange={(event) => save({ bell: event.target.checked })} />
      </SettingsRow>
      {onNavigate && (
        <div className="row">
          <Button onClick={() => onNavigate("settings", "appearance")}>终端颜色与工作台主题</Button>
          <Button onClick={() => onNavigate("health", "notifications")}>通知中心</Button>
        </div>
      )}
    </SettingsGroup>
  );
}
