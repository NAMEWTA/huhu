import { takePackageTransferEntry } from "./transfer-navigation.js";
import { OuterScrollRegion } from "../shell/OuterScrollRegion.js";
import {
  Button,
  Combobox,
  CrossfadeSwitch,
  useCrossfadePaneActive,
  PageHead,
  appearanceController,
  useWorkbenchFeedback,
} from "@huhu/ui";
import "./settings.css";
import { type AppearanceDensity, type Settings } from "@huhu/contracts";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useSettingsPages, type ModuleProps } from "../contributions.js";
import type { EngineClient } from "../engine-client/client.js";
import { useCapability, useEngine, useQueryClient, useEngineEvents } from "../engine-client/react.js";
import { invalidateForEvent, queryKey } from "../engine-client/query.js";
import { t } from "../i18n/zh-CN.js";
import {
  SettingsDataContext,
  type AppearanceRange,
  type DensitySave,
  type RangeSetting,
  type RangeWriteReceipt,
} from "./settings-data.js";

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

// A page can be hidden while its update waits for an earlier settings write.
// Observe the original query through dispatch so a rapid regrant cannot revive the old choice.
function watchStorageAccess(qc: ReturnType<typeof useQueryClient>, vaultId: string) {
  const cache = qc.getQueryCache();
  const info = cache.find<{ readOnly: boolean }>({ queryKey: queryKey(vaultId, "vault.info", {}), exact: true });
  const writable = () => info?.state.status === "success" && info.state.data?.readOnly === false;
  let revoked = !writable();
  const stop = cache.subscribe(({ query, type }) => {
    if (query === info && (type === "removed" || !writable())) revoked = true;
  });
  return () => {
    stop();
    if (revoked) throw new Error("资料库权限已变化，请重新设置备份提示。");
  };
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
  // A delayed settings read must not redirect a later unrelated visit.
  useLayoutEffect(() => {
    if (!active || page?.id !== "data" || settings.isError) takePackageTransferEntry(engine);
  }, [active, page?.id, settings.isError, engine]);
  const [error, setError] = useState<string | null>(null);
  const [densitySave, setDensitySave] = useState<DensitySave | null>(null);
  const [rangePublication, setRangePublication] = useState<{ owner: object; sequence: number } | null>(null);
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
    return submit(patch, density).then(({ saved }) => saved);
  }
  function commitRange(field: RangeSetting, value: number): Promise<RangeWriteReceipt> {
    if (field === "editorFontSize") return submit({ editor: { fontSize: value } });
    delete writes.preview[field];
    return submit({ appearance: { [field]: value } });
  }

  function submit(patch: Record<string, unknown>, density?: AppearanceDensity): Promise<RangeWriteReceipt> {
    setError(null);
    if (density !== undefined) setDensitySave({ phase: "pending", value: density });
    const request = ++writes.latest;
    writes.pending++;
    let refresh = Promise.resolve();
    // 串行提交，确保 Vault 文件按选择顺序保存。
    const checkAccess = patch.storage ? watchStorageAccess(qc, engine.vaultId) : undefined;
    const submitted = writes.tail.then(async () => {
      let errorMessage: string | null = null;
      let zoneChanged = false;
      try {
        checkAccess?.();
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
            // Structural sharing may leave the numeric prop unchanged. Publish
            // this actual writer's sequence only alongside the durable cache.
            setRangePublication({ owner: writes, sequence: request });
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
      return { saved, owner: writes, sequence: request };
    });
  }

  const rangePublished = rangePublication?.owner === writes ? qc.getQueryData<Settings>(key) : undefined;
  return (
    <div className="hu-module-layout" data-testid="settings-module">
      <div className="hu-view-content shell-outer-scroll-frame" data-settings-page={page?.id}>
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
        <OuterScrollRegion
          scrollRef={content}
          label={`${page?.title ?? "设置"}内容`}
          bodyClassName="shell-settings-content"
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
            value={{
              s,
              update,
              updateAppearance,
              previewAppearance,
              cancelAppearancePreview,
              densitySave,
              rangeWrites: {
                owner: writes,
                commit: commitRange,
                ...(rangePublished &&
                  rangePublication && {
                    publication: { sequence: rangePublication.sequence, settings: rangePublished },
                  }),
              },
            }}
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
        </OuterScrollRegion>
      </div>
    </div>
  );
}
