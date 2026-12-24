import {
  SettingsGroup,
  SettingsRow,
  Button,
  Combobox,
  ChoiceSwitch,
  CrossfadeSwitch,
  useCrossfadePaneActive,
  PageHead,
  Select,
  appearanceController,
  useWorkbenchFeedback,
} from "@huhu/ui";
import "./settings.css";
import { RangeField } from "./RangeField.js";
import { SettingsSchema, type AppearanceDensity, type Settings } from "@huhu/contracts";
import { NotebookPen } from "lucide-react";
import { createContext, useContext, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useSettingsPages, type ModuleProps } from "../contributions.js";
import type { EngineClient } from "../engine-client/client.js";
import { useCapability, useEngine, useQueryClient, useEngineEvents } from "../engine-client/react.js";
import { invalidateForEvent, queryKey } from "../engine-client/query.js";
import { t } from "../i18n/zh-CN.js";
import { workbenchTimeZoneOptions } from "./WorkbenchTimeZone.js";

export interface SettingsData {
  s: Settings;
  update(patch: Record<string, unknown>): Promise<boolean>;
  updateAppearance(patch: Partial<Settings["appearance"]>): Promise<boolean>;
  previewAppearance(key: AppearanceRange, value: number): void;
  cancelAppearancePreview(key: AppearanceRange): void;
  densitySave: DensitySave | null;
}
type AppearanceRange = "fontSize" | "navWidth";
type DensitySave =
  | { phase: "pending"; value: AppearanceDensity }
  | { phase: "saved" }
  | { phase: "error"; message: string };

interface SettingsWrites {
  pending: number;
  latest: number;
  tail: Promise<void>;
  saved: Settings | null;
  densityResult: DensitySave | null;
  preview: Partial<Pick<Settings["appearance"], AppearanceRange>>;
}
const settingsWrites = new WeakMap<EngineClient, SettingsWrites>();

function writesFor(engine: EngineClient) {
  let writes = settingsWrites.get(engine);
  if (!writes) {
    writes = { pending: 0, latest: 0, tail: Promise.resolve(), saved: null, densityResult: null, preview: {} };
    settingsWrites.set(engine, writes);
  }
  return writes;
}

const SettingsDataContext = createContext<SettingsData | null>(null);
/** 系统设置页读取当前设置与保存函数（插件设置页各自管理自己的存储，不使用它）。 */
export function useSettingsData(): SettingsData {
  const v = useContext(SettingsDataContext);
  if (!v) throw new Error("useSettingsData 只能在设置模块内使用");
  return v;
}

/** 设置（原型 Preferences）：页面由外壳左侧导航选择（系统页 + 插件页，见注册表）；修改立即生效，随当前 Vault 独立保存。 */
export function SettingsModule({ section, onSection, onNavigate, registerProtection }: ModuleProps) {
  const active = useCrossfadePaneActive();
  const pages = useSettingsPages();
  const page = pages.find((p) => p.id === section);
  const sensitive = page?.id === "safe" || page?.sensitive === true;
  const [locked, setLocked] = useState(false);
  useEngineEvents((event) => {
    if (event.type === "safe.locked") setLocked(true);
    if (event.type === "safe.unlocked") setLocked(false);
  });
  useLayoutEffect(() => {
    if (!active || !sensitive) setLocked(false);
  }, [active, sensitive]);
  const wasSensitive = useRef(sensitive);
  useLayoutEffect(() => {
    wasSensitive.current = sensitive;
  }, [sensitive]);
  const content = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (content.current) content.current.scrollTop = 0;
  }, [page?.id]);
  const [visited, setVisited] = useState<ReadonlySet<string>>(() => new Set());
  if (page && !visited.has(page.id)) setVisited(new Set([...visited, page.id]));
  const engine = useEngine();
  const qc = useQueryClient();
  const settings = useCapability<Settings>("settings.get", {});
  const [error, setError] = useState<string | null>(null);
  const [densitySave, setDensitySave] = useState<DensitySave | null>(null);
  const feedback = useWorkbenchFeedback("settings");
  const writes = writesFor(engine);
  useLayoutEffect(
    () => registerProtection?.({ isProtected: () => writes.pending > 0 || Object.keys(writes.preview).length > 0 }),
    [registerProtection, writes],
  );
  useLayoutEffect(() => {
    if (!active || !sensitive) return;
    return () =>
      qc.removeQueries({
        predicate: (q) => q.queryKey[0] === engine.vaultId && String(q.queryKey[1]).startsWith("safe."),
      });
  }, [active, sensitive, engine, qc, page?.id]);
  const view = useMemo(() => ({ active: false }), [engine]);
  useLayoutEffect(() => {
    view.active = true;
    setError(null);
    setDensitySave(null);
    return () => {
      view.active = false;
    };
  }, [view]);
  if (settings.isError)
    return (
      <div role="alert" className="hu-field-error">
        {settings.error.message}
        <Button onClick={() => void settings.refetch()}>重试</Button>
      </div>
    );
  if (!settings.data) return <p role="status">{t.loading}</p>;
  const s = settings.data;
  const key = queryKey(engine.vaultId, "settings.get", {});
  const applyAppearance = (patch: Partial<Settings["appearance"]>) => {
    const controller = appearanceController();
    controller.setForVault(engine.endpoint, { ...controller.get(), ...patch });
  };
  function previewAppearance(field: AppearanceRange, value: number) {
    writes.preview[field] = value;
    applyAppearance({ [field]: value });
  }
  function cancelAppearancePreview(field: AppearanceRange) {
    if (writes.preview[field] === undefined) return;
    delete writes.preview[field];
    const saved = writes.saved ?? qc.getQueryData<Settings>(key) ?? s;
    applyAppearance({ [field]: saved.appearance[field] });
  }
  function updateAppearance(patch: Partial<Settings["appearance"]>) {
    if (patch.fontSize !== undefined) delete writes.preview.fontSize;
    if (patch.navWidth !== undefined) delete writes.preview.navWidth;
    return update({ appearance: patch }, patch.density);
  }

  function update(patch: Record<string, unknown>, density?: AppearanceDensity) {
    setError(null);
    if (density !== undefined) setDensitySave({ phase: "pending", value: density });
    const request = ++writes.latest;
    writes.pending++;
    let refresh = Promise.resolve();
    // 串行提交，确保 Vault 文件按选择顺序保存。
    const submitted = writes.tail.then(async () => {
      let errorMessage: string | null = null;
      let zoneChanged = false;
      try {
        const next = await engine.call<Settings>("settings.update", { patch }, { write: true });
        zoneChanged = next.dateTime.zone !== (writes.saved ?? s).dateTime.zone;
        writes.saved = next;
      } catch (e) {
        errorMessage = e instanceof Error ? e.message : String(e);
      }
      if (density !== undefined)
        writes.densityResult = errorMessage === null ? { phase: "saved" } : { phase: "error", message: errorMessage };

      const saved = writes.saved;
      if (request === writes.latest) {
        if (saved || patch.appearance) {
          const durable = saved ?? qc.getQueryData<Settings>(key) ?? s;
          appearanceController().setForVault(engine.endpoint, { ...durable.appearance, ...writes.preview });
        }
        if (view.active) {
          if (saved) {
            // 取消旧读取时保留可用查询状态，避免迟到的取消错误卸载正在操作的设置页。
            void qc.cancelQueries({ queryKey: key, exact: true });
            qc.setQueryData(key, saved);
          }
          if (writes.densityResult) setDensitySave(writes.densityResult);
          if (density === undefined) {
            if (patch.appearance && errorMessage) feedback(`保存外观失败，已恢复原设置。${errorMessage}`, "error");
            else setError(errorMessage);
          }
        }
        writes.saved = null;
        writes.densityResult = null;
      }
      if (errorMessage === null && saved) {
        refresh = invalidateForEvent(qc, engine.vaultId, {
          type: "entity.changed",
          payload: { kind: "settings", id: zoneChanged ? "date-time-zone" : "settings", op: "updated" },
        }).then(() => {
          if (view.active && zoneChanged) feedback(`全局时区已设为 ${saved.dateTime.zone}，规则预览与账本归集已重算`);
        });
      }
      return errorMessage === null;
    });
    writes.tail = submitted
      .then(() => undefined)
      .finally(() => {
        writes.pending--;
      });
    return submitted.then(async (saved) => {
      await refresh;
      return saved;
    });
  }

  return (
    <div className="hu-module-layout" data-testid="settings-module">
      <div className="hu-view-content" data-settings-page={page?.id}>
        <PageHead
          title={page?.title ?? "设置"}
          actions={
            <div className="shell-settings-lookup">
              <Combobox
                label="查找设置"
                placeholder="查找设置…"
                emptyText="没有匹配的设置页"
                value=""
                options={pages.map(({ id, title, plugin }) => ({
                  value: id,
                  label: title,
                  hint: plugin === "kernel" ? "系统" : "插件",
                }))}
                onChange={onSection}
              />
            </div>
          }
        />
        <div
          ref={content}
          role="region"
          aria-label={`${page?.title ?? "设置"}内容`}
          tabIndex={0}
          className="hu-scroll hu-page-gutter shell-settings-content"
        >
          {!page && <p role="status">当前设置页不可用，请选择其他设置。</p>}
          {active && sensitive && locked && (
            <div role="status">
              保险箱已锁定。{onNavigate && <Button onClick={() => onNavigate("safe", "all")}>前往解锁</Button>}
            </div>
          )}
          {error ? (
            <div role="alert" className="hu-field-error">
              {error}
            </div>
          ) : null}
          <SettingsDataContext.Provider
            value={{ s, update, updateAppearance, previewAppearance, cancelAppearancePreview, densitySave }}
          >
            <CrossfadeSwitch
              mode={sensitive || wasSensitive.current ? "instant" : "peer"}
              activeKey={page?.id ?? null}
              paneClassName="hu-stack"
              panes={pages
                .filter(({ id, sensitive }) =>
                  id === "safe" || sensitive ? active && !locked && id === page?.id : visited.has(id),
                )
                .map(({ id, component: Page }) => ({ key: id, node: <Page {...(onNavigate && { onNavigate })} /> }))}
            />
          </SettingsDataContext.Provider>
        </div>
      </div>
    </div>
  );
}

export function EditorPage() {
  const { s, update } = useSettingsData();
  const e = s.editor;
  const set = (patch: Record<string, unknown>) => update({ editor: patch });
  const feedback = useWorkbenchFeedback();
  const [resetting, setResetting] = useState(false);
  async function reset() {
    setResetting(true);
    try {
      if (await set(SettingsSchema.shape.editor.parse(undefined))) {
        feedback("已恢复默认编辑器设置", "success", { action: { label: "撤销", onClick: () => void set(e) } });
      }
    } finally {
      setResetting(false);
    }
  }
  return (
    <div data-testid="settings-editor">
      <SettingsGroup title="阅读与编辑">
        <SettingsRow title={<label htmlFor="knowledge-editor-language">知识库编辑器语言</label>}>
          <Select
            id="knowledge-editor-language"
            value={e.knowledgeLocale}
            onChange={(ev) => void set({ knowledgeLocale: ev.target.value })}
          >
            <option value="zh-Hans" lang="zh-Hans">
              简体中文
            </option>
            <option value="en" lang="en">
              English
            </option>
          </Select>
        </SettingsRow>
        <SettingsRow title={t.settings.editorFontSize} description="同步到 Markdown 编辑与阅读区域。">
          <RangeField
            label={t.settings.editorFontSize}
            value={e.fontSize}
            min={14}
            max={20}
            onCommit={(n) => set({ fontSize: n })}
          />
        </SettingsRow>
        <SettingsRow title={t.settings.editorLineHeight} description="调整阅读节奏。">
          <Select
            aria-label={t.settings.editorLineHeight}
            value={String(e.lineHeight)}
            onChange={(ev) => void set({ lineHeight: Number(ev.target.value) })}
          >
            {[1.5, 1.65, 1.8, 2].map((v) => (
              <option key={v} value={String(v)}>
                {v.toFixed(v === 1.65 ? 2 : 1)}
              </option>
            ))}
          </Select>
        </SettingsRow>
        <SettingsRow title={t.settings.editorWidth} description="阅读区域的最大宽度。">
          <Select
            aria-label={t.settings.editorWidth}
            value={e.readableWidth}
            onChange={(ev) => void set({ readableWidth: ev.target.value })}
          >
            <option value="680">680</option>
            <option value="760">760</option>
            <option value="880">880</option>
            <option value="full">{t.settings.widthFull}</option>
          </Select>
        </SettingsRow>
        <SettingsRow title={t.settings.autosave} description={t.settings.autosaveNote}>
          <ChoiceSwitch checked={e.autosave} onChange={(v) => set({ autosave: v })} label={t.settings.autosave} />
        </SettingsRow>
        <SettingsRow title={t.settings.lineNumbers} description="只影响 Markdown 源码视图。">
          <ChoiceSwitch
            checked={e.lineNumbers}
            onChange={(v) => set({ lineNumbers: v })}
            label={t.settings.lineNumbers}
          />
        </SettingsRow>
        <SettingsRow title={t.settings.spellcheck} description="使用浏览器当前语言的拼写检查。">
          <ChoiceSwitch checked={e.spellcheck} onChange={(v) => set({ spellcheck: v })} label={t.settings.spellcheck} />
        </SettingsRow>
        {typeof window !== "undefined" && "huhuHost" in window ? (
          <SettingsRow title={t.settings.linkPreviews} description={t.settings.linkPreviewsNote}>
            <ChoiceSwitch
              checked={e.linkPreviews}
              onChange={(v) => set({ linkPreviews: v })}
              label={t.settings.linkPreviews}
            />
          </SettingsRow>
        ) : null}
        <div className="row">
          <Button icon={NotebookPen} variant="ghost" loading={resetting} onClick={() => void reset()}>
            {t.settings.resetEditor}
          </Button>
        </div>
      </SettingsGroup>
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
      return new Intl.DateTimeFormat("zh-CN", { timeZone: z, dateStyle: "full", timeStyle: "medium" }).format(
        new Date(),
      );
    } catch {
      return "";
    }
  };
  return (
    <div className="hu-settings-stack" data-testid="settings-datetime">
      <SettingsGroup title="工作台全局时区">
        <SettingsRow title={<label htmlFor={zoneId}>{t.settings.zone}</label>}>
          <div className="row">
            <Select
              id={zoneId}
              data-testid="settings-zone"
              value={s.dateTime.zone}
              disabled={pending}
              onChange={(event) => void changeZone(event.currentTarget.value)}
            >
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
        </SettingsRow>
        <div className="shell-date-format-samples">
          <div>
            <span>此刻</span>
            <code data-testid="settings-zone-now">{t.settings.todayIn(today(s.dateTime.zone))}</code>
          </div>
        </div>
      </SettingsGroup>
    </div>
  );
}
