import { seedPluginPreferences } from "../../../../apps/engine/test/fixtures/plugin-preferences.js";
import { boot as bootEngine, type RunningEngine } from "../../../../apps/engine/src/boot.js";

export type { RunningEngine };

export function boot(
  options: Parameters<typeof bootEngine>[0],
  plugins: Readonly<Record<string, boolean>> = {},
): ReturnType<typeof bootEngine> {
  if (options.create) seedPluginPreferences(options.vaultPath, { mail: true, ...plugins });
  return bootEngine(options);
}
