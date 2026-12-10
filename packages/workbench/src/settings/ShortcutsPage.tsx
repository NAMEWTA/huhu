import { DataTable, SettingsGroup } from "@huhu/ui";
import { useEffect, useState } from "react";
import { SHORTCUTS, displayKeys } from "../shortcuts.js";
import { t } from "../i18n/zh-CN.js";
import { host } from "./host.js";

function browserPlatform(): string {
  if (typeof navigator === "undefined") return "linux";
  const { userAgentData, platform } = navigator as Navigator & { userAgentData?: { platform?: string } };
  return /mac/i.test(userAgentData?.platform ?? platform) ? "darwin" : "linux";
}

/** 设置 → 快捷键：只读，来自已实现快捷键的登记表。 */
export function ShortcutsPage() {
  const [platform, setPlatform] = useState(browserPlatform);
  useEffect(() => {
    void host()
      ?.appInfo()
      .then(
        (i) => setPlatform(i.platform),
        () => undefined,
      );
  }, []);
  const c = t.settings.shortcuts;
  return (
    <div data-testid="settings-shortcuts">
      <SettingsGroup title={c.title} description={c.note}>
        <DataTable
          label={c.title}
          rows={SHORTCUTS}
          rowKey={(s) => s.keys}
          rowTestId="shortcut-row"
          columns={[
            { id: "action", header: c.action, width: 420, cell: (s) => s.action },
            { id: "keys", header: c.keys, width: 160, cell: (s) => <kbd>{displayKeys(s.keys, platform)}</kbd> },
            { id: "scope", header: c.scope, width: 160, cell: (s) => s.scope },
          ]}
        />
      </SettingsGroup>
    </div>
  );
}
