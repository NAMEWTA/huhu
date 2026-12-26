import { noteTemplateInput } from "@huhu/contracts";
import { useNewNoteName, NoteTemplateSelect } from "./NoteCreation.js";
import { Field, FormDialog } from "@huhu/ui";
import { Button } from "@huhu/ui/controls";
import { FilePlus, ListTodo, Wallet, type LucideIcon } from "lucide-react";
import {
  createContext,
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { StoreApi } from "zustand/vanilla";
import type { CommandContribution, ContributionRegistry } from "../contributions.js";
import { type VaultMetadata, useCapability, useDiscoveredCapabilities, useEngine } from "../engine-client/react.js";
import { captureOpenRequestSource, requestOpenPath } from "../state/open-request.js";
import type { UiState } from "../state/ui-store.js";
import { focusOpenedModule } from "./destination-focus.js";

const entries = [
  { id: "tasks.new", icon: ListTodo, module: "tasks", capability: "tasks.create", label: "新建任务" },
  { id: "notes.new", icon: FilePlus, module: "notes", capability: "notes.create", label: "新建笔记" },
  { id: "ledger.record", icon: Wallet, module: "ledger", capability: "ledger.records.create", label: "记一笔" },
] as const;

export function isQuickCommand(command: CommandContribution) {
  return entries.some((entry) => entry.id === command.id && entry.module === command.plugin);
}

interface NoteRequest {
  ui: StoreApi<UiState>;
  template: "blank" | "quick-note";
}
export interface QuickAction {
  id: CommandContribution["id"];
  label: string;
  icon: LucideIcon;
  open(trigger?: HTMLElement, note?: NoteRequest): void;
}
const Actions = createContext<readonly QuickAction[]>([]);
export function useQuickActions() {
  return useContext(Actions);
}

export function QuickActionsProvider({
  registry,
  ready,
  children,
}: {
  registry: ContributionRegistry;
  ready: boolean;
  children: ReactNode;
}) {
  const engine = useEngine();
  const snapshot = useSyncExternalStore(registry.subscribe, registry.getSnapshot);
  const capabilities = useDiscoveredCapabilities();
  const vault = useCapability<VaultMetadata>("vault.info", { view: "metadata" });
  const writable = ready && !vault.isError && vault.data?.readOnly === false && !capabilities.isError;
  const [request, setRequest] = useState<(NoteRequest & { trigger: HTMLElement | null; source: () => boolean }) | null>(
    null,
  );
  const current = useRef<readonly QuickAction[]>([]);
  const actions = useMemo(() => {
    const available: QuickAction[] = [];
    if (!writable || snapshot.pluginsPending) return available;
    for (const { id, label, icon, module, capability } of entries) {
      if (
        !snapshot.modules.some((item) => item.id === module && item.plugin === module) ||
        !capabilities.data?.some((item) => item.name === capability)
      )
        continue;
      const command = snapshot.commands.find((item) => item.id === id && item.plugin === module);
      if (!command) continue;
      const action: QuickAction = {
        id,
        label,
        icon,
        open(trigger, note) {
          if (
            !current.current.includes(action) ||
            registry.getSnapshot() !== snapshot ||
            document.querySelector("dialog[open]")
          )
            return;
          if (id === "notes.new" && note) {
            setRequest({ ...note, trigger: trigger ?? null, source: captureOpenRequestSource(engine, "notes") });
          } else command.run();
        },
      };
      available.push(action);
    }
    return available;
  }, [writable, capabilities.data, snapshot, registry, engine]);
  useLayoutEffect(() => {
    current.current = actions;
    return () => {
      current.current = [];
    };
  }, [actions]);
  const canCreateNote = (list: readonly QuickAction[]) => list.some(({ id }) => id === "notes.new");
  return (
    <Actions.Provider value={actions}>
      {children}
      {request && (
        <NewNote
          initialTemplate={request.template}
          trigger={request.trigger}
          enabled={canCreateNote(actions)}
          onClosed={(path) => {
            setRequest(null);
            const { ui, source } = request;
            if (!path || !source()) return;
            void ui.getState().openModule("notes", {
              isCurrent: () => source() && canCreateNote(current.current) && registry.hasVisiblePlugin("notes"),
              onOpen: () => {
                if (!source()) return;
                requestOpenPath(path, true);
                focusOpenedModule(ui, "notes");
              },
            });
          }}
        />
      )}
    </Actions.Provider>
  );
}

function NewNote({
  initialTemplate,
  trigger,
  enabled,
  onClosed,
}: {
  initialTemplate: NoteRequest["template"];
  trigger: HTMLElement | null;
  enabled: boolean;
  onClosed(path: string | null): void;
}) {
  const engine = useEngine();
  const id = useId();
  const nameField = useRef<HTMLInputElement>(null);
  const returnFocus = useRef(trigger);
  const [name, setName] = useNewNoteName();
  const [template, setTemplate] = useState<string>(initialTemplate);
  const [open, setOpen] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const writing = useRef(false);
  const saved = useRef<string | null>(null);
  const close = () => setOpen(false);
  const submit = async () => {
    if (!enabled || !open || !name.trim() || writing.current) return;
    writing.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await engine.call<{ path: string }>(
        "notes.create",
        { name: name.trim(), ...noteTemplateInput(template) },
        { write: true },
      );
      saved.current = result.path;
      close();
    } catch (cause) {
      writing.current = false;
      setBusy(false);
      setError(cause instanceof Error ? cause.message : String(cause));
      nameField.current?.focus();
    }
  };
  return (
    <FormDialog
      open={open}
      title="新建笔记"
      testId="quick-new-note"
      compact
      layout="small-form"
      busy={busy}
      initialFocusRef={nameField}
      returnFocusRef={returnFocus}
      error={enabled ? error : "当前无法创建笔记，请检查笔记插件和资料库写入权限。"}
      onClose={close}
      onClosed={() => onClosed(saved.current)}
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      actions={(formId) => (
        <>
          <Button disabled={busy} onClick={close}>
            取消
          </Button>
          <Button type="submit" form={formId} variant="primary" loading={busy} disabled={!enabled || !name.trim()}>
            创建笔记
          </Button>
        </>
      )}
      main={
        <>
          <Field label="笔记名称" htmlFor={id + "-name"}>
            <input
              ref={nameField}
              id={id + "-name"}
              required
              value={name}
              readOnly={busy}
              placeholder="输入笔记名称"
              onChange={(event) => {
                setName(event.target.value);
                setError(null);
              }}
              onKeyDown={(event) => {
                if (
                  event.key === "Enter" &&
                  (event.repeat || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229)
                )
                  event.preventDefault();
              }}
            />
          </Field>
          <Field label="笔记模板" htmlFor={id + "-template"}>
            <NoteTemplateSelect id={id + "-template"} value={template} disabled={busy} onChange={setTemplate} />
          </Field>
        </>
      }
    />
  );
}
