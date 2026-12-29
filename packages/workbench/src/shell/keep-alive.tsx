import { Dialog, SettingsRow, useCrossfadePaneActive, useWorkbenchFeedback } from "@huhu/ui";
import { Button } from "@huhu/ui/controls";
import { Activity, memo, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState } from "react";
import { QueryClientContext } from "@tanstack/react-query";
import { useStore } from "zustand";
import type { StoreApi } from "zustand/vanilla";
import type { ModuleContribution, ModuleProps, ModuleProtection } from "../contributions.js";
import { ModuleReadsActive, useEngineEvents } from "../engine-client/react.js";
import { settlementDocs, currentDirtyDocs, isRegistered, type DirtyDoc } from "../state/flushers.js";
import { registerModuleLeaveGuard, registerPageAdmission, type PageChange, type UiState } from "../state/ui-store.js";

const LIMIT = 4;
type Choice = {
  id: string;
  title: string;
  save?: () => Promise<boolean>;
  discard?: () => Promise<boolean>;
  documents: boolean;
};
interface Settlement {
  choices: Choice[];
  returnFocus(): HTMLElement | null;
  verify(id: string): Promise<boolean>;
  current(): boolean;
  finish(id?: string): boolean;
}

function policy(module: ModuleContribution) {
  if (module.id === "safe") return "on-demand";
  if (module.id === "homecli" || module.id === "ssh" || module.id === "tools") return "while-tab-open";
  return module.keepAlive === "on-demand" ? "on-demand" : "lru";
}

function SettlementDialog({ request }: { request: Settlement }) {
  const cancel = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(true);
  const released = useRef<string | undefined>(undefined);
  async function settle(choice: Choice, action: () => Promise<boolean>) {
    if (busy || !open || !request.current()) return;
    setBusy(true);
    try {
      if (!(await action()) || !request.current() || !(await request.verify(choice.id)) || !request.current())
        throw new Error();
      released.current = choice.id;
      setOpen(false);
    } catch {
      setError("未能完成结算，页面已保留。请重试或取消。");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open={open}
      title="4 个页面都有未完成的工作"
      description="请先释放一个页面，再打开新页面。"
      testId="keepalive-settle"
      layout="confirmation"
      initialFocusRef={cancel}
      resolveReturnFocus={request.returnFocus}
      busy={busy}
      error={error}
      onClose={() => setOpen(false)}
      onClosed={() => {
        const id = released.current;
        if (!id || !request.current()) {
          request.finish();
          return;
        }
        // The exit animation is also an asynchronous boundary.
        void request
          .verify(id)
          .catch(() => false)
          .then((clear) => {
            if (!request.current()) {
              request.finish();
              return;
            }
            if (clear && request.finish(id)) return;
            released.current = undefined;
            setError("页面又有未完成的工作，请重新确认。");
            setOpen(true);
          });
      }}
      actions={
        <Button ref={cancel} disabled={busy} onClick={() => setOpen(false)}>
          取消
        </Button>
      }
    >
      {request.choices.map((choice) => (
        <SettingsRow key={choice.id} title={choice.title}>
          {choice.save && (
            <Button disabled={busy} onClick={() => void settle(choice, choice.save!)}>
              {choice.documents ? "保存所有未保存文档并释放" : "保存并释放"}
              {choice.title}
            </Button>
          )}
          {choice.discard && (
            <Button disabled={busy} onClick={() => void settle(choice, choice.discard!)}>
              放弃更改并释放{choice.title}
            </Button>
          )}
          {!choice.save && !choice.discard && <span>请等待操作完成</span>}
        </SettingsRow>
      ))}
    </Dialog>
  );
}

type Register = (id: string, protection: ModuleProtection) => () => void;

// Self-managed document and task sessions keep their event subscriptions. The mail and MCP views
// additionally own polling effects which must be disconnected while parked, without losing local state.
export const ModulePane = memo(function ModulePane({
  module,
  ui,
  navigate,
  register,
  settingsSection,
  alongsideHome,
}: {
  module: ModuleContribution;
  ui: StoreApi<UiState>;
  navigate: NonNullable<ModuleProps["onNavigate"]>;
  register: Register;
  settingsSection?: string | undefined;
  alongsideHome: boolean;
}) {
  const { id, component: View, sections } = module;
  const active = useCrossfadePaneActive();
  const stored = useStore(ui, (state) => state.sections[id]);
  const section =
    settingsSection ??
    (sections?.length ? (sections.find((item) => item.id === stored)?.id ?? sections[0]!.id) : (stored ?? ""));
  const pauseEffects = module.keepAlive === "lru" && (id === "mail" || id === "mcp");
  // Activity disconnects child effects on hide. Preserve their last protections until the
  // outer pane is evicted or the effects can register again on reveal.
  const bindings = useMemo(() => new Set<() => void>(), [id, register]);
  const releaseBindings = useCallback(() => {
    for (const release of bindings) release();
    bindings.clear();
  }, [bindings]);
  useLayoutEffect(() => releaseBindings, [releaseBindings]);
  useLayoutEffect(() => (active ? undefined : releaseBindings), [active, releaseBindings]);
  const bind = useCallback(
    (protection: ModuleProtection) => {
      const release = register(id, protection);
      if (!pauseEffects) return release;
      bindings.add(release);
      return () => {
        if (ui.getState().activeModule === id && bindings.delete(release)) release();
      };
    },
    [register, id, bindings, pauseEffects, ui],
  );
  const guard = useCallback<NonNullable<ModuleProps["registerLeaveGuard"]>>(
    (fn) => registerModuleLeaveGuard(ui, id, fn),
    [ui, id],
  );
  const onSection = useCallback((next: string) => ui.getState().setSection(id, next), [ui, id]);
  const view = (
    <View
      active={active || alongsideHome}
      section={section}
      onSection={onSection}
      onNavigate={navigate}
      registerLeaveGuard={guard}
      registerProtection={bind}
    />
  );
  const live = active || policy(module) === "while-tab-open" || id === "notes" || id === "home" || id === "tasks";
  return (
    <ModuleReadsActive.Provider value={live}>
      {pauseEffects ? <Activity mode={active ? "visible" : "hidden"}>{view}</Activity> : view}
    </ModuleReadsActive.Provider>
  );
});

export function useKeepAlive(ui: StoreApi<UiState>, modules: readonly ModuleContribution[], ready: boolean) {
  const feedback = useWorkbenchFeedback();
  const active = useStore(ui, (s) => s.activeModule);
  const cache = useContext(QueryClientContext);
  useLayoutEffect(() => {
    if (active !== "safe" || !ready || !cache) return;
    return () => cache.removeQueries({ predicate: (q) => String(q.queryKey[1]).startsWith("safe.") });
  }, [cache, active, ready]);
  const tabs = useStore(ui, (s) => s.openTabs);
  const protections = useMemo(() => new Map<string, Set<ModuleProtection>>(), [ui]);
  const register = useCallback<Register>(
    (id, protection) => {
      const records = protections.get(id) ?? new Set<ModuleProtection>();
      protections.set(id, records);
      records.add(protection);
      return () => {
        records.delete(protection);
        if (!records.size) protections.delete(id);
      };
    },
    [protections],
  );
  const [request, setRequest] = useState<Settlement>();
  const pending = useRef<Settlement | undefined>(undefined);
  const [revision, setRevision] = useState(0);
  const [safeRevision, setSafeRevision] = useState(0);
  const mounted = useRef<string[]>([]);
  const available = useMemo(() => new Map(modules.map((module) => [module.id, module])), [modules]);
  const order = useCallback(
    (target: string | null, open: readonly string[]) => {
      const ids = mounted.current.filter(
        (id) => id !== target && open.includes(id) && available.has(id) && policy(available.get(id)!) === "lru",
      );
      // Reserve the incoming slot even if plugin discovery has not completed yet.
      const incoming = target ? available.get(target) : undefined;
      if (target && (!incoming || policy(incoming) !== "while-tab-open")) ids.push(target);
      return ids;
    },
    [available],
  );
  const slots = ready ? order(active, tabs) : [];
  useLayoutEffect(() => {
    mounted.current = slots;
  });
  useEngineEvents((event) => {
    if (event.type === "safe.locked") setSafeRevision((n) => n + 1);
    if (event.type === "knowledge.policyChanged") {
      pending.current?.finish();
      mounted.current = [];
      setRevision((n) => n + 1);
      ui.getState().setPaletteOpen(false);
    }
  });
  useLayoutEffect(() => {
    if (!ready) return;
    let live = true;
    function admit(change: PageChange) {
      if (pending.current) return false;
      const next = order(change.target, change.tabs);
      const enter = (release?: string) => {
        if (!live || !change.current()) return false;
        const previous = mounted.current;
        const starting = ui.getState();
        const reserved = next.filter((id) => id !== release);
        mounted.current = reserved;
        let committed = false;
        try {
          committed = change.commit();
          return committed;
        } finally {
          // A refused or throwing commit before the store changed must not
          // silently reserve/evict a slot. If the store already departed (for
          // example onOpen throws), keep its actual slot ordering instead.
          if (
            !committed &&
            mounted.current === reserved &&
            ui.getState().activeModule === starting.activeModule &&
            ui.getState().openTabs === starting.openTabs
          )
            mounted.current = previous;
        }
      };
      if (next.length <= LIMIT) return enter();
      const candidates = next.slice(0, -1);
      function choose(docs: Awaited<ReturnType<typeof settlementDocs>>) {
        if (!live || pending.current || !change.current()) return false;
        const readRecords = (id: string) => Array.from(protections.get(id) ?? []).filter((item) => item.isProtected());
        const editor = (id: string) => id === "notes" || id === "tasks";
        if (
          candidates.some(editor) &&
          (docs.some(({ doc, revision }) => !isRegistered(doc) || doc.revision() !== revision) ||
            currentDirtyDocs().some((doc) => !docs.some((entry) => entry.doc === doc)))
        )
          return false;
        const free = candidates.find((id) => !readRecords(id).length && !(editor(id) && docs.length));
        if (free) return enter(free);
        return new Promise<boolean>((resolve, reject) => {
          const current = (): boolean => live && pending.current === settlement && change.current();
          const completed = new Map<ModuleProtection, unknown>();
          const savedDocs = new Map<DirtyDoc, { revision: number; local: boolean }>();
          let authorized: (() => boolean) | undefined;
          const unsettled = (doc: DirtyDoc) => {
            const saved = savedDocs.get(doc);
            return !saved?.local || saved.revision !== doc.revision();
          };
          const clear = (id: string) =>
            current() &&
            !!authorized?.() &&
            !readRecords(id).length &&
            (!editor(id) || !currentDirtyDocs().some(unsettled));
          const inspect = async (id: string) => {
            if (!current()) return false;
            if (editor(id)) docs = await settlementDocs();
            if (!current()) return false;
            settlement.choices = candidates.map(makeChoice);
            return true;
          };
          function makeChoice(id: string): Choice {
            const records = readRecords(id);
            const versions = new Map(records.map((record) => [record, record.version?.()]));
            const dirty = editor(id) ? docs.filter(({ doc }) => unsettled(doc)) : [];
            const revisions = new Map((editor(id) ? docs : []).map(({ doc, revision }) => [doc, revision]));
            const choice: Choice = { id, title: available.get(id)!.title, documents: !!dirty.length };
            const same = () =>
              current() &&
              readRecords(id).every((record) => versions.has(record) && versions.get(record) === record.version?.()) &&
              (!editor(id) ||
                ([...revisions].every(([doc, rev]) => isRegistered(doc) && doc.revision() === rev) &&
                  currentDirtyDocs().every((doc) => revisions.has(doc))));
            async function run(action: "save" | "discard") {
              authorized = undefined;
              const releases = dirty.map(({ doc }) => doc.holdAutosave?.());
              try {
                if (!(await inspect(id)) || !same()) return false;
                for (const record of records) {
                  if (!same()) return false;
                  if (!protections.get(id)?.has(record) || !record.isProtected()) continue;
                  if (completed.has(record) && completed.get(record) === record.version?.()) return false;
                  const ok = await record[action]!();
                  if (!current()) return false;
                  if (ok) completed.set(record, versions.get(record));
                  if (!(await inspect(id)) || !same() || !ok) return false;
                }
                for (const { doc, revision } of dirty) {
                  if (!same()) return false;
                  if (!doc.isDirty()) continue;
                  if (savedDocs.get(doc)?.revision === revision) return false;
                  const result = await doc.saveRevision({ revision, current: same });
                  if (!current()) return false;
                  if (result) savedDocs.set(doc, { revision, local: result === "draft" });
                  if (!(await inspect(id)) || !same() || !result || (result !== "draft" && doc.isDirty())) return false;
                }
                authorized = same;
                return clear(id);
              } catch {
                if (current()) await inspect(id).catch(() => false);
                return false;
              } finally {
                for (const release of releases) release?.();
              }
            }
            if (records.every((item) => item.save)) choice.save = () => run("save");
            if (!dirty.length && records.length && records.every((item) => item.discard))
              choice.discard = () => run("discard");
            return choice;
          }
          const settlement: Settlement = {
            choices: candidates.map(makeChoice),
            returnFocus: change.returnFocus,
            current,
            async verify(id) {
              if (!(await inspect(id)) || !current()) return false;
              return clear(id);
            },
            finish(id) {
              if (pending.current !== settlement) return true;
              if (id !== undefined && !clear(id)) return false;
              pending.current = undefined;
              setRequest(undefined);
              try {
                resolve(id !== undefined && enter(id));
              } catch (cause) {
                // The original caller must receive the actual navigation
                // failure, even after the async settlement dialog has closed.
                reject(cause);
              }
              return true;
            },
          };
          pending.current = settlement;
          setRequest(settlement);
        });
      }
      return candidates.some((id) => id === "notes" || id === "tasks")
        ? settlementDocs().then(choose, () => {
            if (live && change.current()) feedback("未能确认文档保存状态，已保留当前页面。", "error");
            return false;
          })
        : choose([]);
    }
    const unbind = registerPageAdmission(ui, admit);
    return () => {
      live = false;
      pending.current?.finish();
      unbind();
    };
  }, [ready, ui, order, available, protections, revision, feedback]);
  const retained = ready
    ? modules.filter((module) =>
        policy(module) === "while-tab-open"
          ? tabs.includes(module.id) || active === module.id
          : slots.includes(module.id),
      )
    : [];
  return {
    retained,
    register,
    revision,
    safeRevision,
    dialog: request ? <SettlementDialog request={request} /> : null,
  };
}
