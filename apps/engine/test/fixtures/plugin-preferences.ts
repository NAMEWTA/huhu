import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  PLUGIN_PREFERENCES_FILE,
  PluginPreferencesFileSchema,
} from "../../../../packages/kernel/src/plugin-preferences.js";

/** 为尚未打开的测试 Vault 写入用例指定的插件选择。 */
export function seedPluginPreferences(vaultRoot: string, choices: Readonly<Record<string, boolean>>): void {
  const entries = Object.entries(choices);
  if (entries.length === 0) return;
  const overrides = Object.fromEntries(entries.map(([id, enabled]) => [id, { enabled }]));
  const data = PluginPreferencesFileSchema.parse({ formatVersion: 1, revision: 1, overrides });
  const file = path.join(vaultRoot, PLUGIN_PREFERENCES_FILE);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(data, null, 2) + "\n", { flag: "wx" });
}
