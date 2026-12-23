import { Select, SettingsGroup, SettingsRow, Button, EmptyState, SearchBox } from "@huhu/ui";
import { host } from "@huhu/workbench";
import { useId, useState, type FormEvent } from "react";
import {
  deviceDefaults,
  saveDevicePreferences,
  terminalScrollbackChoices,
  useDevicePreferences,
  type DevicePreferences,
} from "./device-preferences.js";
import { canScaleTerminal } from "./SshTerminal.js";
import { SshVaultSettings } from "./SshVaultSettings.js";
import { SshStartupSettings } from "./SshStartupSettings.js";
import { authLabels } from "./host-record.js";
import { AuthKind } from "../shared/host-auth.js";
import { TerminalHighlightSettings } from "./TerminalHighlightSettings.js";

const labels = { layout: "通用与布局", terminal: "终端", files: "文件与传输", connection: "连接" };
type Category = keyof typeof labels;

const fields = {
  tabs: "工作区标签方向",
  paneTools: "分栏工具栏位置",
  paneToolOrder: "工具栏顺序",
  paneToolSize: "工具栏尺寸",
  paneToolsMovable: "允许在工作区移动工具栏",
  groupVerticalTabs: "纵向标签按同目标分组",
  collapseVerticalGroups: "默认收起纵向标签组",
  restoreWorkspace: "打开工作区时恢复上次视图",
  fontSize: "终端字号",
  font: "终端字体",
  terminalLineHeight: "终端行距",
  terminalCursor: "终端光标样式",
  terminalCursorBlink: "终端光标闪烁",
  terminalScrollback: "终端回滚行数",
  terminalWordSeparator: "终端选词分隔符",
  terminalLinkActivation: "允许在终端打开链接",
  terminalCopyOnSelect: "终端选中即复制",
  terminalRightClickWord: "终端右键选择单词",
  terminalScrollOnInput: "键入时滚动到终端底部",
  terminalHighlightRules: "终端关键词高亮",
  terminalCompletion: "从快捷命令补全终端输入",
  terminalBellNotice: "显示终端响铃通知",
  defaultAuthKind: "新建主机默认认证方式",
  showDotFiles: "显示以点开头的文件",
  fileSort: "文件排序方式",
  remoteOnLeft: "双栏默认将远端放在左侧",
  fileOpenMode: "独立文件窗口打开方式",
  showPaneFiles: "进入工作区时展开分栏文件",
  paneFilePosition: "附属文件面板位置",
  showFileTree: "显示远端目录树",
  hiddenFileColumns: "文件表列显示",
  downloadDirectory: "默认下载目录",
  initialRemoteDirectory: "新文件视图的远端起始目录",
  followShellDirectory: "文件面板跟随 Shell",
  followFileDirectory: "Shell 跟随文件面板",
} satisfies Partial<Record<keyof DevicePreferences, string>>;
const keys = {
  layout: [
    "tabs",
    "paneTools",
    "groupVerticalTabs",
    "collapseVerticalGroups",
    "paneToolOrder",
    "paneToolSize",
    "paneToolsMovable",
    "restoreWorkspace",
  ],
  terminal: [
    "fontSize",
    "font",
    "terminalLineHeight",
    "terminalCursor",
    "terminalCursorBlink",
    "terminalScrollback",
    "terminalWordSeparator",
    "terminalLinkActivation",
    "terminalCopyOnSelect",
    "terminalRightClickWord",
    "terminalScrollOnInput",
    "terminalHighlightRules",
    "terminalCompletion",
    "terminalBellNotice",
  ],
  files: [
    "showDotFiles",
    "fileSort",
    "remoteOnLeft",
    "fileOpenMode",
    "showPaneFiles",
    "paneFilePosition",
    "showFileTree",
    "hiddenFileColumns",
    "downloadDirectory",
    "initialRemoteDirectory",
    "followShellDirectory",
    "followFileDirectory",
  ],
  connection: ["defaultAuthKind"],
} as const satisfies Record<Category, readonly (keyof typeof fields)[]>;
const startupSearch = "SSH 启动与恢复 启动时自动连接的主机 工作区恢复策略";
const vaultSearch = {
  files: "并发传输数 SFTP",
  connection:
    "连接超时（秒） 协议保活间隔（秒） 协议保活最大次数 断线后自动重连 自动重连次数 重试间隔 退避上限 同主机的新终端复用 SSH 连接",
  terminal: "录制与历史 允许开始新的终端录制 录制历史上限",
};

function DeviceForm({ category, filter }: { category: Category; filter: string }) {
  const fileOpenModeId = useId();
  const saved = useDevicePreferences();
  const [base, setBase] = useState(saved);
  const [draft, setDraft] = useState(saved);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const shown = (field: keyof typeof fields) =>
    keys[category].some((key) => key === field) &&
    (labels[category].toLowerCase().includes(filter) || fields[field].toLowerCase().includes(filter));
  const desktop = Boolean(host());
  const different = (key: keyof typeof fields) => JSON.stringify(draft[key]) !== JSON.stringify(base[key]);
  const changed = keys[category].some(different);
  function set<Key extends keyof DevicePreferences>(key: Key, value: DevicePreferences[Key]) {
    setNotice("");
    setError("");
    setDraft((current) => ({ ...current, [key]: value }));
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    const patch = Object.fromEntries(keys[category].filter(different).map((key) => [key, draft[key]]));
    try {
      const next = saveDevicePreferences(patch);
      setBase(next);
      setDraft(next);
      setNotice("已保存到本机。");
      setError("");
    } catch {
      setError("无法保存本机设置，请核对输入和设备存储。");
    }
  }
  return (
    <SettingsGroup
      as="form"
      title={category === "files" ? "本机文件视图" : category === "connection" ? "本机新建主机设置" : labels[category]}
      onSubmit={submit}
    >
      <p>保存后应用到本机。</p>
      {shown("tabs") && (
        <SettingsRow label title={fields.tabs}>
          <Select value={draft.tabs} onChange={(event) => set("tabs", event.target.value === "left" ? "left" : "top")}>
            <option value="top">上方</option>
            <option value="left">左侧</option>
          </Select>
        </SettingsRow>
      )}
      {shown("paneTools") && (
        <SettingsRow label title={fields.paneTools}>
          <Select
            value={draft.paneTools}
            onChange={(event) =>
              set(
                "paneTools",
                event.target.value === "bottom" ? "bottom" : event.target.value === "hidden" ? "hidden" : "top",
              )
            }
          >
            <option value="top">上方</option>
            <option value="bottom">下方</option>
            <option value="hidden">隐藏</option>
          </Select>
        </SettingsRow>
      )}
      {shown("groupVerticalTabs") && (
        <SettingsRow label title={fields.groupVerticalTabs}>
          <input
            type="checkbox"
            checked={draft.groupVerticalTabs}
            onChange={(event) => set("groupVerticalTabs", event.target.checked)}
          />
        </SettingsRow>
      )}
      {shown("collapseVerticalGroups") && (
        <SettingsRow label title={fields.collapseVerticalGroups}>
          <input
            type="checkbox"
            checked={draft.collapseVerticalGroups}
            onChange={(event) => set("collapseVerticalGroups", event.currentTarget.checked)}
          />
        </SettingsRow>
      )}
      {shown("paneToolOrder") && (
        <SettingsRow label title={fields.paneToolOrder}>
          <Select
            value={draft.paneToolOrder}
            onChange={(event) =>
              set("paneToolOrder", event.target.value === "monitor-first" ? "monitor-first" : "files-first")
            }
          >
            <option value="files-first">文件在前</option>
            <option value="monitor-first">监控在前</option>
          </Select>
        </SettingsRow>
      )}
      {shown("paneToolSize") && (
        <SettingsRow label title={fields.paneToolSize}>
          <Select
            value={draft.paneToolSize}
            onChange={(event) =>
              set(
                "paneToolSize",
                event.target.value === "large" ? "large" : event.target.value === "medium" ? "medium" : "small",
              )
            }
          >
            <option value="small">小</option>
            <option value="medium">中</option>
            <option value="large">大</option>
          </Select>
        </SettingsRow>
      )}
      {shown("paneToolsMovable") && (
        <SettingsRow label title={fields.paneToolsMovable}>
          <input
            type="checkbox"
            checked={draft.paneToolsMovable}
            onChange={(event) => set("paneToolsMovable", event.currentTarget.checked)}
          />
        </SettingsRow>
      )}
      {shown("restoreWorkspace") && (
        <SettingsRow label title={fields.restoreWorkspace}>
          <input
            type="checkbox"
            checked={draft.restoreWorkspace}
            onChange={(event) => set("restoreWorkspace", event.target.checked)}
          />
        </SettingsRow>
      )}
      {shown("restoreWorkspace") && <p>该选项只恢复视图。断开的连接仍需手动重连。</p>}

      {shown("fontSize") && (
        <SettingsRow label title={fields.fontSize}>
          <input
            type="number"
            value={Number.isNaN(draft.fontSize) ? "" : draft.fontSize}
            required
            min={9}
            max={28}
            disabled={!canScaleTerminal()}
            onChange={(event) => set("fontSize", event.target.valueAsNumber)}
          />
        </SettingsRow>
      )}
      {shown("fontSize") && !canScaleTerminal() && <p>当前宿主不支持终端布局缩放。</p>}
      {shown("font") && (
        <SettingsRow label title={fields.font}>
          <Select
            value={draft.font}
            onChange={(event) =>
              set(
                "font",
                event.target.value === "jetbrains" ? "jetbrains" : event.target.value === "system" ? "system" : "theme",
              )
            }
          >
            <option value="theme">跟随 Huhu 主题</option>
            <option value="jetbrains">JetBrains Mono</option>
            <option value="system">系统等宽字体</option>
          </Select>
        </SettingsRow>
      )}
      {shown("terminalLineHeight") && (
        <SettingsRow label title={fields.terminalLineHeight}>
          <Select
            value={draft.terminalLineHeight}
            onChange={(event) => set("terminalLineHeight", event.target.value === "roomy" ? "roomy" : "normal")}
          >
            <option value="normal">标准</option>
            <option value="roomy">宽松</option>
          </Select>
        </SettingsRow>
      )}
      {shown("terminalCursor") && (
        <SettingsRow label title={fields.terminalCursor}>
          <Select
            value={draft.terminalCursor}
            onChange={(event) =>
              set(
                "terminalCursor",
                event.target.value === "bar" ? "bar" : event.target.value === "underline" ? "underline" : "block",
              )
            }
          >
            <option value="block">方块</option>
            <option value="bar">竖线</option>
            <option value="underline">下划线</option>
          </Select>
        </SettingsRow>
      )}
      {shown("terminalCursorBlink") && (
        <SettingsRow label title={fields.terminalCursorBlink}>
          <input
            type="checkbox"
            checked={draft.terminalCursorBlink}
            onChange={(event) => set("terminalCursorBlink", event.target.checked)}
          />
        </SettingsRow>
      )}
      {shown("terminalScrollback") && (
        <SettingsRow label title={fields.terminalScrollback}>
          <Select
            value={draft.terminalScrollback}
            onChange={(event) =>
              set(
                "terminalScrollback",
                terminalScrollbackChoices.find((lines) => lines === Number(event.target.value)) ??
                  deviceDefaults.terminalScrollback,
              )
            }
          >
            {terminalScrollbackChoices.map((lines) => (
              <option value={lines} key={lines}>
                {lines}
              </option>
            ))}
          </Select>
        </SettingsRow>
      )}
      {shown("terminalWordSeparator") && (
        <SettingsRow label title={fields.terminalWordSeparator}>
          <input
            type="text"
            value={draft.terminalWordSeparator}
            maxLength={100}
            onChange={(event) => set("terminalWordSeparator", event.currentTarget.value)}
          />
        </SettingsRow>
      )}
      {shown("terminalLinkActivation") && (
        <SettingsRow label title={fields.terminalLinkActivation}>
          <input
            type="checkbox"
            checked={draft.terminalLinkActivation}
            onChange={(event) => set("terminalLinkActivation", event.currentTarget.checked)}
          />
        </SettingsRow>
      )}
      {(
        [
          "terminalCopyOnSelect",
          "terminalRightClickWord",
          "terminalScrollOnInput",
          "terminalCompletion",
          "terminalBellNotice",
        ] as const
      ).map(
        (field) =>
          shown(field) && (
            <SettingsRow key={field} label title={fields[field]}>
              <input
                type="checkbox"
                checked={draft[field]}
                onChange={(event) => set(field, event.currentTarget.checked)}
              />
            </SettingsRow>
          ),
      )}
      {shown("terminalHighlightRules") && (
        <TerminalHighlightSettings
          label={fields.terminalHighlightRules}
          rules={draft.terminalHighlightRules}
          change={(rules) => set("terminalHighlightRules", rules)}
        />
      )}
      {shown("defaultAuthKind") &&
        (desktop ? (
          <SettingsRow label title={fields.defaultAuthKind}>
            <Select
              value={draft.defaultAuthKind}
              onChange={(event) => set("defaultAuthKind", AuthKind.parse(event.currentTarget.value))}
            >
              {AuthKind.options.map((kind) => (
                <option key={kind} value={kind}>
                  {authLabels[kind]}
                </option>
              ))}
            </Select>
          </SettingsRow>
        ) : (
          <p>在桌面应用中设置新建 SSH 主机的默认认证。</p>
        ))}
      {category === "terminal" && !filter && <p>配色跟随 Huhu 外观。减少回滚行数会截去本机已打开视图中更早的内容。</p>}
      {shown("showDotFiles") && (
        <SettingsRow label title={fields.showDotFiles}>
          <input
            type="checkbox"
            checked={draft.showDotFiles}
            onChange={(event) => set("showDotFiles", event.target.checked)}
          />
        </SettingsRow>
      )}
      {shown("fileSort") && (
        <SettingsRow label title={fields.fileSort}>
          <Select
            value={draft.fileSort}
            onChange={(event) =>
              set(
                "fileSort",
                event.target.value === "size" ? "size" : event.target.value === "modified" ? "modified" : "name",
              )
            }
          >
            <option value="name">名称</option>
            <option value="modified">最近修改</option>
            <option value="size">大小（降序）</option>
          </Select>
        </SettingsRow>
      )}
      {shown("remoteOnLeft") && (
        <SettingsRow label title={fields.remoteOnLeft}>
          <input
            type="checkbox"
            checked={draft.remoteOnLeft}
            onChange={(event) => set("remoteOnLeft", event.target.checked)}
          />
        </SettingsRow>
      )}
      {shown("showPaneFiles") && (
        <SettingsRow label title={fields.showPaneFiles}>
          <input
            type="checkbox"
            checked={draft.showPaneFiles}
            onChange={(event) => set("showPaneFiles", event.target.checked)}
          />
        </SettingsRow>
      )}
      {shown("showPaneFiles") && <p>打开工作区时，工具栏可见的已连接分栏会展开文件视图。</p>}
      {shown("paneFilePosition") && (
        <SettingsRow label title={fields.paneFilePosition}>
          <Select
            value={draft.paneFilePosition}
            onChange={(event) =>
              set("paneFilePosition", event.currentTarget.value as DevicePreferences["paneFilePosition"])
            }
          >
            <option value="below">下方</option>
            <option value="left">左侧</option>
            <option value="right">右侧</option>
          </Select>
        </SettingsRow>
      )}
      {shown("showFileTree") && (
        <SettingsRow label title={fields.showFileTree}>
          <input
            type="checkbox"
            checked={draft.showFileTree}
            onChange={(event) => set("showFileTree", event.currentTarget.checked)}
          />
        </SettingsRow>
      )}
      {shown("hiddenFileColumns") && (
        <fieldset className="hu-stack">
          <legend>{fields.hiddenFileColumns}</legend>
          {Object.entries({ size: "大小", mtime: "修改时间", mode: "权限" } as const).map(([key, label]) => {
            const column = key as DevicePreferences["hiddenFileColumns"][number];
            return (
              <SettingsRow key={column} label title={<>显示{label}</>}>
                <input
                  type="checkbox"
                  checked={!draft.hiddenFileColumns.includes(column)}
                  onChange={(event) =>
                    set(
                      "hiddenFileColumns",
                      event.currentTarget.checked
                        ? draft.hiddenFileColumns.filter((id) => id !== column)
                        : [...draft.hiddenFileColumns, column],
                    )
                  }
                />
              </SettingsRow>
            );
          })}
        </fieldset>
      )}
      {shown("initialRemoteDirectory") && (
        <SettingsRow label title={fields.initialRemoteDirectory}>
          <input
            value={draft.initialRemoteDirectory}
            maxLength={4096}
            placeholder="远端登录目录"
            onChange={(event) => set("initialRemoteDirectory", event.currentTarget.value)}
          />
        </SettingsRow>
      )}
      {shown("downloadDirectory") &&
        (desktop ? (
          <SettingsRow label title={fields.downloadDirectory}>
            <input
              value={draft.downloadDirectory}
              maxLength={4096}
              placeholder="本机绝对目录"
              onChange={(event) => set("downloadDirectory", event.currentTarget.value)}
            />
          </SettingsRow>
        ) : (
          <p>浏览器管理本地下载位置。</p>
        ))}
      {shown("fileOpenMode") && desktop && (
        <SettingsRow title={<label htmlFor={fileOpenModeId}>{fields.fileOpenMode}</label>}>
          <Select
            id={fileOpenModeId}
            value={draft.fileOpenMode}
            onChange={(event) => set("fileOpenMode", event.target.value === "window" ? "window" : "tab")}
          >
            <option value="tab">工作台内</option>
            <option value="window">独立窗口</option>
          </Select>
        </SettingsRow>
      )}
      {(["followShellDirectory", "followFileDirectory"] as const).map(
        (field) =>
          shown(field) && (
            <SettingsRow key={field} label title={fields[field]}>
              <input type="checkbox" checked={draft[field]} onChange={(event) => set(field, event.target.checked)} />
            </SettingsRow>
          ),
      )}
      <div className="ssh-workspace-controls">
        <Button variant="primary" type="submit" disabled={!changed}>
          {category === "files" ? "保存本机文件设置" : "保存设置"}
        </Button>
        <Button
          disabled={!changed}
          onClick={() => {
            setBase(saved);
            setDraft(saved);
            setNotice("");
            setError("");
          }}
        >
          取消修改
        </Button>
        <Button
          onClick={() => {
            setDraft((current) => ({
              ...current,
              ...Object.fromEntries(keys[category].map((key) => [key, deviceDefaults[key]])),
            }));
            setNotice("默认值已载入，保存后生效。");
            setError("");
          }}
        >
          恢复本类默认
        </Button>
      </div>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
    </SettingsGroup>
  );
}

export function SshSettingsPage() {
  const [category, select] = useState<Category>("layout");
  const [query, search] = useState("");
  const filter = query.trim().toLowerCase();
  const matchesDevice = (key: Category) => keys[key].some((field) => fields[field].toLowerCase().includes(filter));
  const matchesVault = (key: keyof typeof vaultSearch) => vaultSearch[key].toLowerCase().includes(filter);
  const matchesCategory = (key: Category) => labels[key].toLowerCase().includes(filter);
  const matchesStartup = startupSearch.toLowerCase().includes(filter);
  const categories = (Object.keys(labels) as Category[]).filter(
    (key) =>
      matchesCategory(key) ||
      matchesDevice(key) ||
      ((key === "connection" || key === "files" || key === "terminal") && matchesVault(key)) ||
      (key === "connection" && matchesStartup),
  );
  const selected = categories.includes(category) ? category : categories[0];
  return (
    <section data-testid="ssh-settings" aria-label="SSH 设置" className="hu-stack">
      <SearchBox value={query} onChange={search} placeholder="搜索 SSH 设置" />
      <div className="ssh-workspace-controls" aria-label="SSH 设置分类">
        {categories.map((key) => (
          <Button key={key} aria-pressed={selected === key} onClick={() => select(key)}>
            {labels[key]}
          </Button>
        ))}
      </div>
      {selected ? (
        <div className="hu-settings-stack">
          {(matchesCategory(selected) || matchesDevice(selected)) && (
            <DeviceForm key={selected} category={selected} filter={filter} />
          )}
          {selected === "connection" && (matchesCategory("connection") || matchesVault("connection")) && (
            <SshVaultSettings section="connection" />
          )}
          {selected === "connection" && (matchesCategory("connection") || matchesStartup) && <SshStartupSettings />}
          {selected === "files" && (labels.files.includes(filter) || matchesVault("files")) && (
            <SshVaultSettings section="transfer" />
          )}
          {selected === "terminal" && (matchesCategory("terminal") || matchesVault("terminal")) && (
            <SshVaultSettings section="recording" />
          )}
        </div>
      ) : (
        <EmptyState title="没有匹配的 SSH 设置" />
      )}
    </section>
  );
}
