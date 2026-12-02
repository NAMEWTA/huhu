import { Button, ChoiceSwitch, CrossfadeSwitch, PageHead, Select, WorkbenchToaster, appearanceController, useWorkbenchFeedback } from "@huhu/ui";
import { RangeField } from "./RangeField.js";
import type { Settings } from "@huhu/contracts";
import { NotebookPen } from "lucide-react";
import { createContext, useContext, useId, useState } from "react";
import { useSettingsPages, type ModuleProps } from "../contributions.js";
import { useCapability, useEngine, useQueryClient } from "../engine-client/react.js";
import { invalidateForEvent } from "../engine-client/query.js";
import { t } from "../i18n/zh-CN.js";
import { workbenchTimeZoneOptions } from "./WorkbenchTimeZone.js";

export interface SettingsData {
  s: Settings;
  update(patch: Record<string, unknown>): Promise<void>;
}
const SettingsDataContext = createContext<SettingsData | null>(null);
/** 系统设置页读取当前设置与保存函数（插件设置页各自管理自己的存储，不使用它）。 */
export function useSettingsData(): SettingsData {
  const v = useContext(SettingsDataContext);
  if (!v) throw new Error("useSettingsData 只能在设置模块内使用");
  return v;
}

/** 设置（原型 Preferences）：页面由外壳左侧导航选择（系统页 + 插件页，见注册表）；修改立即生效，随当前 Vault 独立保存。 */
export function SettingsModule({ section, onNavigate }: ModuleProps) {
  const pages = useSettingsPages();
  const page = pages.find((p) => p.id === section);
  const [visited, setVisited] = useState<ReadonlySet<string>>(() => new Set());
  if (page && !visited.has(page.id)) setVisited(new Set([...visited, page.id]));
  const engine = useEngine();
  const qc = useQueryClient();
  const settings = useCapability<Settings>("settings.get", {});
  const [error, setError] = useState<string | null>(null);
  const feedback = useWorkbenchFeedback("settings");
  if (settings.isError)
    return (
      <div role="alert" className="hu-field-error">
        {settings.error.message}
        <Button onClick={() => void settings.refetch()}>重试</Button>
      </div>
    );
  if (!settings.data) return <p>{t.loading}</p>;
  const s = settings.data;

  async function update(patch: Record<string, unknown>) {
    setError(null);
    try {
      const next = await engine.call<Settings>("settings.update", { patch }, { write: true });
      appearanceController().set(next.appearance);
      const zoneChanged = next.dateTime.zone !== s.dateTime.zone;
      await invalidateForEvent(qc, engine.vaultId, { type: "entity.changed", payload: { kind: "settings", id: zoneChanged ? "date-time-zone" : "settings", op: "updated" } });
      if (zoneChanged) feedback(`全局时区已设为 ${next.dateTime.zone}，规则预览与账本归集已重算`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <div className="hu-module-layout" data-testid="settings-module">
      <WorkbenchToaster scope="settings" />
      <div className="hu-view-content">
        <PageHead title={page?.title ?? "设置"} description="修改立即生效，随当前 Vault 独立保存。" />
        <div className="shell-system-scroll hu-scroll shell-settings-content">
          {error ? (
            <div role="alert" className="hu-field-error">
              {error}
            </div>
          ) : null}
          <SettingsDataContext.Provider value={{ s, update }}>
            <CrossfadeSwitch activeKey={page?.id ?? null} paneClassName="hu-stack" panes={pages.filter(({ id }) => visited.has(id)).map(({ id, component: Page }) => ({ key: id, node: <Page {...(onNavigate && { onNavigate })} /> }))} />
          </SettingsDataContext.Provider>
        </div>
      </div>
    </div>
  );
}

export function EditorPage() {
  const { s, update } = useSettingsData();
  const e = s.editor;
  const set = (patch: Record<string, unknown>) => void update({ editor: patch });
  return (
    <div data-testid="settings-editor">
      <section className="hu-settings-section hu-card">
        <h2>阅读与编辑</h2>
        <div className="hu-setting-row">
          <label htmlFor="knowledge-editor-language">知识库编辑器语言</label>
          <select id="knowledge-editor-language" value={e.knowledgeLocale} onChange={(ev) => set({ knowledgeLocale: ev.target.value })}>
            <option value="zh-Hans" lang="zh-Hans">
              简体中文
            </option>
            <option value="en" lang="en">
              English
            </option>
          </select>
        </div>
        <div className="hu-setting-row">
          <div>
            <strong>{t.settings.editorFontSize}</strong>
            <p>同步到 Markdown 编辑与阅读区域。</p>
          </div>
          <RangeField label={t.settings.editorFontSize} value={e.fontSize} min={14} max={20} onCommit={(n) => set({ fontSize: n })} />
        </div>
        <div className="hu-setting-row">
          <div>
            <strong>{t.settings.editorLineHeight}</strong>
            <p>调整阅读节奏。</p>
          </div>
          <select aria-label={t.settings.editorLineHeight} value={String(e.lineHeight)} onChange={(ev) => set({ lineHeight: Number(ev.target.value) })}>
            {[1.5, 1.65, 1.8, 2].map((v) => (
              <option key={v} value={String(v)}>
                {v.toFixed(v === 1.65 ? 2 : 1)}
              </option>
            ))}
          </select>
        </div>
        <div className="hu-setting-row">
          <div>
            <strong>{t.settings.editorWidth}</strong>
            <p>阅读区域的最大宽度。</p>
          </div>
          <select aria-label={t.settings.editorWidth} value={e.readableWidth} onChange={(ev) => set({ readableWidth: ev.target.value })}>
            <option value="680">680</option>
            <option value="760">760</option>
            <option value="880">880</option>
            <option value="full">{t.settings.widthFull}</option>
          </select>
        </div>
        <div className="hu-setting-row">
          <div>
            <strong>{t.settings.autosave}</strong>
            <p>{t.settings.autosaveNote}</p>
          </div>
          <ChoiceSwitch checked={e.autosave} onChange={(v) => set({ autosave: v })} label={t.settings.autosave} />
        </div>
        <div className="hu-setting-row">
          <div>
            <strong>{t.settings.lineNumbers}</strong>
            <p>只影响 Markdown 源码视图。</p>
          </div>
          <ChoiceSwitch checked={e.lineNumbers} onChange={(v) => set({ lineNumbers: v })} label={t.settings.lineNumbers} />
        </div>
        <div className="hu-setting-row">
          <div>
            <strong>{t.settings.spellcheck}</strong>
            <p>使用浏览器当前语言的拼写检查。</p>
          </div>
          <ChoiceSwitch checked={e.spellcheck} onChange={(v) => set({ spellcheck: v })} label={t.settings.spellcheck} />
        </div>
        {typeof window !== "undefined" && "huhuHost" in window ? (
          <div className="hu-setting-row">
            <div>
              <strong>{t.settings.linkPreviews}</strong>
              <p>{t.settings.linkPreviewsNote}</p>
            </div>
            <ChoiceSwitch checked={e.linkPreviews} onChange={(v) => set({ linkPreviews: v })} label={t.settings.linkPreviews} />
          </div>
        ) : null}
        <div className="row">
          <Button icon={NotebookPen} variant="ghost" onClick={() => set({ fontSize: 16, lineHeight: 1.8, readableWidth: "full", autosave: true, lineNumbers: true, spellcheck: false, linkPreviews: false, knowledgeLocale: "zh-Hans" })}>
            {t.settings.resetEditor}
          </Button>
        </div>
      </section>
    </div>
  );
}

export function DateTimePage() {
  const { s, update } = useSettingsData();
  const zoneId = useId();
  const [pending, setPending] = useState(false);
  const list = workbenchTimeZoneOptions(s.dateTime.zone);
  const changeZone = async (zone: string | null) => {
    setPending(true);
    try {
      await update({ dateTime: { zone } });
    } finally {
      setPending(false);
    }
  };
  const today = (z: string) => {
    try {
      return new Intl.DateTimeFormat("zh-CN", { timeZone: z, dateStyle: "full", timeStyle: "medium" }).format(new Date());
    } catch {
      return "";
    }
  };
  return (
    <div data-testid="settings-datetime">
      <section className="hu-settings-section hu-card">
        <h2>工作台全局时区</h2>
        <div className="hu-stack">
          <label htmlFor={zoneId}>{t.settings.zone}</label>
          <div className="row">
            <Select id={zoneId} data-testid="settings-zone" value={s.dateTime.zone} disabled={pending} onChange={(event) => void changeZone(event.currentTarget.value)}>
              {list.map((zone) => (
                <option key={zone} value={zone}>
                  {zone}
                </option>
              ))}
            </Select>
            <Button variant="ghost" disabled={pending} onClick={() => void changeZone(null)}>
              {t.settings.resetZone}
            </Button>
          </div>
        </div>
        <div className="shell-date-format-samples">
          <div>
            <span>此刻</span>
            <code data-testid="settings-zone-now">{t.settings.todayIn(today(s.dateTime.zone))}</code>
          </div>
        </div>
      </section>
      <section className="hu-settings-section hu-card">
        <h2>统一交互规范</h2>
        <div className="shell-date-help-grid">
          <div>
            <strong>日期</strong>
            <p>原生日期控件：年／月／日逐项输入，方向键移动，周一开始一周。</p>
          </div>
          <div>
            <strong>时间</strong>
            <p>24 小时制，时／分逐项输入；提醒按所选时区保存为绝对时间。</p>
          </div>
        </div>
      </section>
    </div>
  );
}
