import { Badge, Button, IconButton, showWorkbenchFeedback } from "@huhu/ui";
import { CircleCheck, Plus, X } from "lucide-react";
import { useRef, useState, useLayoutEffect } from "react";
import type { ModuleProps } from "../contributions.js";
import { createRequestId } from "../engine-client/client.js";
import { useCapability, useEngine, useQueryClient } from "../engine-client/react.js";
import { tHome } from "../i18n/zh-CN.js";
import { registerExitParticipant } from "../state/exit-participants.js";
import { registerFlusher } from "../state/flushers.js";
import { WidgetReadStatus } from "./WidgetReadStatus.js";

interface HabitsView {
  habits: { id: string; title: string; done: boolean }[];
}

/** 习惯（在专注卡片下方）：当日勾选；跨日（按设置的时区）自动清空勾选，习惯本身保留。 */
export function HabitsCard({ registerProtection }: { registerProtection?: ModuleProps["registerProtection"] } = {}) {
  const engine = useEngine();
  const qc = useQueryClient();
  const habits = useCapability<HabitsView>("home.habits.get", {});
  const [title, setTitle] = useState("");
  const adding = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const pendingRemoval = useRef(new Set<string>());
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const refresh = () => qc.invalidateQueries({ queryKey: [engine.vaultId, "home.habits.get"] });
  const draft = useRef({ title: "", key: "" });
  const pending = useRef(0);
  const clear = () => {
    draft.current = { title: "", key: "" };
    setTitle("");
  };
  async function add() {
    const input = draft.current;
    if (adding.current || !input.title.trim()) return false;
    adding.current = true;
    try {
      const ok = await act({ action: "add", title: input.title.trim() }, input.key);
      if (!ok || draft.current !== input) return false;
      clear();
      return true;
    } finally {
      adding.current = false;
    }
  }
  useLayoutEffect(() => {
    const busy = () => adding.current || !!pending.current || !!pendingRemoval.current.size;
    return registerProtection?.({
      isProtected: () => busy() || !!draft.current.title,
      version: () => draft.current.key,
      save: () => (busy() ? false : add()),
      discard: () => {
        if (busy()) return false;
        clear();
        return true;
      },
    });
  }, [registerProtection, engine, qc]);

  async function act(input: Record<string, unknown>, key?: string): Promise<boolean> {
    pending.current++;
    setError(null);
    try {
      await engine.call("home.habits.update", input, { write: true, ...(key && { idempotencyKey: key }) });
      await refresh();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      pending.current--;
    }
  }

  function remove(habit: HabitsView["habits"][number]) {
    const { id, title } = habit;
    if (pendingRemoval.current.has(id)) return;
    pendingRemoval.current.add(id);
    setHidden((current) => new Set(current).add(id));
    let writing: Promise<void> | undefined;
    const complete = () => {
      pendingRemoval.current.delete(id);
      unregister();
      unregisterVaultSwitch();
      setHidden((current) => new Set([...current].filter((item) => item !== id)));
    };
    const commit = () => {
      clearTimeout(timer);
      writing ??= engine
        .call("home.habits.update", { action: "remove", id }, { write: true })
        .then(refresh)
        .finally(complete);
      return writing;
    };
    const timer = setTimeout(
      () =>
        void commit().catch((cause: unknown) => {
          showWorkbenchFeedback(cause instanceof Error ? cause.message : "无法删除习惯", "error");
        }),
      5000,
    );
    const unregister = registerFlusher(commit);
    const unregisterVaultSwitch = registerExitParticipant(async ({ reason }) => {
      if (reason !== "vault") return true;
      try {
        await commit();
        return true;
      } catch (cause) {
        showWorkbenchFeedback(cause instanceof Error ? cause.message : "无法删除习惯", "error");
        return false;
      }
    });
    showWorkbenchFeedback(`已移除「${title}」`, "info", {
      action: {
        label: "撤销",
        onClick: () => {
          if (!writing) {
            clearTimeout(timer);
            complete();
          }
        },
      },
    });
  }

  if (!habits.data || habits.isError)
    return <WidgetReadStatus title={tHome.habits.title} failed={habits.isError} retry={() => void habits.refetch()} />;
  const list = habits.data.habits.filter(({ id }) => !hidden.has(id));
  return (
    <div className="hu-dashboard-habits" data-testid="card-habits" aria-label={tHome.habits.title}>
      <div className="shell-card-head">
        <h2>
          <CircleCheck size={16} aria-hidden />
          {tHome.focusCard.habits}
        </h2>
        <Badge tone="success">
          {list.filter((h) => h.done).length} / {list.length}
        </Badge>
      </div>
      {list.length === 0 ? <div className="hu-mini-empty">{tHome.habits.empty}</div> : null}
      {list.map((h) => (
        <div key={h.id} className="row" data-testid="habit-row">
          <label className="shell-habit-row">
            <input type="checkbox" checked={h.done} onChange={() => void act({ action: "toggle", id: h.id })} />
            {h.title}
          </label>
          <IconButton icon={X} label={tHome.habits.remove(h.title)} onClick={() => remove(h)} />
        </div>
      ))}
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <input
          aria-label={tHome.habits.newLabel}
          placeholder={tHome.habits.newLabel}
          value={title}
          maxLength={60}
          onChange={(e) => {
            draft.current = { title: e.target.value, key: createRequestId() };
            setTitle(e.target.value);
          }}
        />
        <Button type="submit" icon={Plus} controlSize="compact" disabled={!title.trim()}>
          {tHome.habits.add}
        </Button>
      </form>
      {error ? (
        <div role="alert" className="hu-field-error">
          {error}
        </div>
      ) : null}
    </div>
  );
}
