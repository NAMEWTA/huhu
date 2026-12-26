import "./habit-list.css";
import type { DashboardBoard } from "@huhu/contracts";
import { Badge, Button, IconButton, useWorkbenchFeedback } from "@huhu/ui";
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

// The authenticated HomeDashboard owns unfinished actions. A layout preview
// can unmount the widget without releasing its draft, retry key or leave guard.
export function useHabitWork(registerProtection?: ModuleProps["registerProtection"]) {
  const engine = useEngine();
  const qc = useQueryClient();
  const feedback = useWorkbenchFeedback();
  const live = useRef(false);
  const owner = useRef("");
  const [writing, setWriting] = useState(false);
  const [title, setTitle] = useState("");
  const adding = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const pendingRemoval = useRef(new Map<string, () => void>());
  useLayoutEffect(() => {
    live.current = true;
    const removals = pendingRemoval.current;
    return () => {
      live.current = false;
      for (const cancel of removals.values()) cancel();
    };
  }, []);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const refresh = async () => {
    if (live.current) await qc.invalidateQueries({ queryKey: [engine.vaultId, "home.habits.get"] });
  };
  const draft = useRef({ title: "", key: "" });
  const pending = useRef(0);
  const busy = () => adding.current || !!pending.current || !!pendingRemoval.current.size;
  const protectedWork = () => busy() || !!draft.current.title;
  const clear = () => {
    setError(null);
    draft.current = { title: "", key: "" };
    setTitle("");
  };
  async function add() {
    const input = draft.current;
    if (!live.current || busy() || !input.title.trim()) return false;
    adding.current = true;
    try {
      const ok = await act({ action: "add", title: input.title.trim() }, input.key);
      if (!live.current || !ok || draft.current !== input) return false;
      clear();
      return true;
    } finally {
      adding.current = false;
    }
  }
  useLayoutEffect(() => {
    return registerProtection?.({
      isProtected: protectedWork,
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
    setWriting(true);
    setError(null);
    try {
      await engine.call("home.habits.update", input, { write: true, ...(key && { idempotencyKey: key }) });
      await refresh();
      return true;
    } catch (e) {
      if (live.current && (!key || key === draft.current.key)) setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      pending.current--;
      if (live.current && !pending.current) setWriting(false);
    }
  }

  function remove(habit: HabitsView["habits"][number]) {
    const { id, title } = habit;
    if (pendingRemoval.current.has(id)) return;
    setHidden((current) => new Set(current).add(id));
    let writing: Promise<void> | undefined;
    const complete = () => {
      if (pendingRemoval.current.get(id) !== complete) return;
      pendingRemoval.current.delete(id);
      clearTimeout(timer);
      unregister();
      unregisterVaultSwitch();
      if (live.current) setHidden((current) => new Set([...current].filter((item) => item !== id)));
    };
    const commit = () => {
      if (!live.current || pendingRemoval.current.get(id) !== complete) return Promise.resolve();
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
          if (live.current) feedback(cause instanceof Error ? cause.message : "无法删除习惯", "error");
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
        if (live.current) feedback(cause instanceof Error ? cause.message : "无法删除习惯", "error");
        return false;
      }
    });
    pendingRemoval.current.set(id, complete);
    feedback(`已移除「${title}」`, "info", {
      action: {
        label: "撤销",
        onClick: () => {
          if (!writing) complete();
        },
      },
    });
  }

  return {
    canCommit: (board: DashboardBoard) =>
      !protectedWork() ||
      board.instances.some(
        (item) => item.widgetType === "widget:kernel:habits" && item.instanceId === owner.current && !item.hidden,
      ),
    forInstance(id: string) {
      if (protectedWork() && owner.current !== id) return null;
      const claim = () => {
        if (!live.current || (protectedWork() && owner.current !== id)) return false;
        owner.current = id;
        return true;
      };
      return {
        title,
        error,
        hidden,
        submitting: writing || hidden.size > 0,
        edit(value: string) {
          if (draft.current.title === value || !claim()) return;
          draft.current = { title: value, key: value ? createRequestId() : "" };
          setTitle(value);
          setError(null);
        },
        add: () => claim() && add(),
        toggle: (habit: string) => claim() && act({ action: "toggle", id: habit }),
        remove: (habit: HabitsView["habits"][number]) => claim() && remove(habit),
      };
    },
  };
}

type HabitWork = ReturnType<typeof useHabitWork>;
export function HabitsCard({
  work,
  cardTitle,
}: {
  work: ReturnType<HabitWork["forInstance"]>;
  cardTitle?: string | undefined;
}) {
  const habits = useCapability<HabitsView>("home.habits.get", {});
  if (!work) return <p>原习惯卡仍有未完成操作，请先处理。</p>;
  const { title, error, hidden, submitting, edit, add, toggle, remove } = work;
  if (!habits.data || habits.isError)
    return (
      <WidgetReadStatus
        title={cardTitle || tHome.habits.title}
        failed={habits.isError}
        retry={() => void habits.refetch()}
      />
    );
  const list = habits.data.habits.filter(({ id }) => !hidden.has(id));
  return (
    <div className="hu-dashboard-habits" data-testid="card-habits" aria-label={cardTitle || tHome.habits.title}>
      <div className="shell-card-head">
        <h2>
          <CircleCheck size={16} aria-hidden />
          {cardTitle || tHome.focusCard.habits}
        </h2>
        <Badge tone="success">
          {list.filter((h) => h.done).length} / {list.length}
        </Badge>
      </div>
      {list.length === 0 ? <div className="hu-mini-empty">{tHome.habits.empty}</div> : null}
      {list.map((h) => (
        <div key={h.id} className="row" data-testid="habit-row">
          <label className="shell-habit-row">
            <input type="checkbox" checked={h.done} onChange={() => void toggle(h.id)} />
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
          onChange={(e) => edit(e.target.value)}
        />
        <Button type="submit" icon={Plus} controlSize="compact" disabled={submitting || !title.trim()}>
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
