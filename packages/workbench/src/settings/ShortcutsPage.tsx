import { Button, DataTable, EmptyState, SearchBox, SettingsGroup } from "@huhu/ui";
import { useEffect, useRef, useState } from "react";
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
  const [query, setQuery] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const needle = query.trim().toLowerCase();
  const rows = SHORTCUTS.filter((s) => [s.action, displayKeys(s.keys, platform), s.scope].some((text) => text.toLowerCase().includes(needle)));
  return (
    <div data-testid="settings-shortcuts">
      <SettingsGroup title={c.title} description={c.note}>
        <div>
          <SearchBox inputRef={search} value={query} onChange={setQuery} placeholder="搜索操作、按键或范围…" />
        </div>
        <DataTable
          label={c.title}
          rows={rows}
          empty={
            <EmptyState
              title="没有匹配的快捷键"
              action={
                <Button
                  variant="ghost"
                  onClick={() => {
                    setQuery("");
                    search.current?.focus();
                  }}
                >
                  清除筛选
                </Button>
              }
            />
          }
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
