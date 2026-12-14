import { Button, Dialog, Field, useWorkbenchFeedback } from "@huhu/ui";
import { createContext, useCallback, useContext, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode, type Ref } from "react";
import type { ContributionRegistry } from "../contributions.js";
import { useCapability, useDiscoveredCapabilities, useEngine } from "../engine-client/react.js";

const entries = [
  { id: "inbox.capture", module: "inbox", capability: "inbox.capture", label: "快速捕获" },
  { id: "tasks.new", module: "tasks", capability: "tasks.create", label: "新建任务" },
  { id: "notes.new", module: "notes", capability: "notes.create", label: "新建笔记" },
  { id: "ledger.record", module: "ledger", capability: "ledger.records.create", label: "记一笔" },
] as const;

type OpenCapture = (trigger?: HTMLElement) => void;
export interface QuickAction {
  id: (typeof entries)[number]["id"];
  label: string;
  open(trigger?: HTMLElement): void;
}
const Actions = createContext<readonly QuickAction[]>([]);
export function useQuickActions() {
  return useContext(Actions);
}

/** 只有已登记的动作才能打开对应表单。命令由所属模块处理离场检查、草稿和保存。 */
export function QuickActionsProvider({ registry, ready, onOpenCapture, children }: { registry: ContributionRegistry; ready: boolean; onOpenCapture(id: string): void; children: ReactNode }) {
  const snapshot = useSyncExternalStore(registry.subscribe, registry.getSnapshot);
  const capabilities = useDiscoveredCapabilities();
  const vault = useCapability<{ readOnly: boolean }>("vault.info");
  const writable = ready && !vault.isError && vault.data?.readOnly === false && !capabilities.isError;
  const capture = useRef<OpenCapture>(null);
  const current = useRef<readonly QuickAction[]>([]);
  const actions = useMemo(() => {
    const available: QuickAction[] = [];
    if (!writable || snapshot.pluginsPending) return available;
    for (const { id, label, module, capability } of entries) {
      if (!snapshot.modules.some((item) => item.id === module && item.plugin === module) || !capabilities.data?.some((item) => item.name === capability)) continue;
      const command = snapshot.commands.find((item) => item.id === id && item.plugin === module);
      if (id !== "inbox.capture" && !command) continue;
      const action: QuickAction = {
        id,
        label,
        open(trigger) {
          if (!current.current.includes(action) || registry.getSnapshot() !== snapshot || document.querySelector("dialog[open]")) return;
          if (id === "inbox.capture") capture.current?.(trigger);
          else command?.run();
        },
      };
      available.push(action);
    }
    return available;
  }, [writable, capabilities.data, snapshot, registry]);
  useLayoutEffect(() => {
    current.current = actions;
    return () => {
      current.current = [];
    };
  }, [actions]);
  return (
    <Actions.Provider value={actions}>
      {children}
      <QuickCapture ref={capture} enabled={actions.some(({ id }) => id === "inbox.capture")} onOpenCapture={onOpenCapture} />
    </Actions.Provider>
  );
}

/** 快捷键和外壳按钮打开同一个实例，取消不丢失当前资料库的草稿。 */
function QuickCapture({ ref, enabled, onOpenCapture }: { ref: Ref<OpenCapture>; enabled: boolean; onOpenCapture(id: string): void }) {
  const engine = useEngine();
  const feedback = useWorkbenchFeedback();
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const invoker = useRef<HTMLElement>(null);
  const writing = useRef(false);
  const saved = useRef(false);
  const clearSaved = () => {
    if (saved.current) setBody("");
    saved.current = false;
  };
  const show = useCallback(
    (trigger?: HTMLElement) => {
      if (!enabled || writing.current || document.querySelector("dialog[open]")) return;
      invoker.current = trigger ?? null;
      setOpen(true);
      setError(null);
    },
    [enabled],
  );
  useImperativeHandle(ref, () => show, [show]);
  useEffect(() => {
    if (!enabled) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.altKey) return;
      if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === "n") {
        if (document.querySelector("dialog[open]")) return;
        event.preventDefault();
        show();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [show, enabled]);
  const close = () => {
    setOpen(false);
    setError(null);
  };
  const submit = async () => {
    const text = body.trim();
    if (!enabled || !text || writing.current) return;
    writing.current = true;
    setBusy(true);
    setError(null);
    try {
      const { id } = await engine.call<{ id: string }>("inbox.capture", { body: text }, { write: true });
      saved.current = true;
      close();
      feedback("已收集到收件箱", "success", { action: { label: "查看", onClick: () => onOpenCapture(id) } });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      writing.current = false;
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={open}
      title="快速捕获"
      description="写下一个想法，稍后在收件箱里整理。"
      onClose={close}
      onClosed={clearSaved}
      returnFocusRef={invoker}
      resolveReturnFocus={() => (invoker.current ? document.querySelector<HTMLElement>('[data-testid="capture-trigger"]') : null)}
      busy={busy}
      testId="quick-capture"
      error={!enabled && !busy ? "当前无法收集，草稿已保留。请检查收件箱和资料库写入权限。" : error}
      actions={
        <>
          <Button disabled={busy} onClick={close}>
            取消
          </Button>
          <Button variant="primary" loading={busy} disabled={!enabled || body.trim() === ""} data-testid="quick-capture-save" onClick={() => void submit()}>
            收集
          </Button>
        </>
      }
    >
      <Field label="想法">
        <textarea
          aria-label="快速捕获内容"
          placeholder="写下想法或待办…"
          rows={4}
          value={body}
          readOnly={busy}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && e.nativeEvent.keyCode !== 229) {
              e.preventDefault();
              void submit();
            }
          }}
        />
      </Field>
    </Dialog>
  );
}
