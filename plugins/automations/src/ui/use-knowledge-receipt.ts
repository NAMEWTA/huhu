import type { EventPayload } from "@huhu/contracts";
import {
  captureTransientIntentSource,
  ModuleReadsActive,
  useDiscoveredCapabilities,
  useEngine,
  useEngineEvents,
  useEngineEventStreamState,
  useHasCapability,
  useModuleIcons,
} from "@huhu/workbench";
import { useContext, useLayoutEffect, useRef, useState } from "react";

type Engine = ReturnType<typeof useEngine>;
type Read<T> = (engine: Engine, signal: AbortSignal) => Promise<T>;
type Result<T> = { engine: Engine; read: Read<T>; current(): boolean; data: T | null };

// A receipt can outlive both the history page's query key and Notes' current grant.
// Never hydrate it from an earlier grant, even during a same-key background refetch.
export function useKnowledgeReceipt<T>(
  read: Read<T> | null,
  matches: (planId?: string, occurrenceId?: string) => boolean,
) {
  const engine = useEngine();
  const active = useContext(ModuleReadsActive);
  const allowed = useHasCapability("knowledge.jobs.read");
  const discovery = useDiscoveredCapabilities();
  const reconnecting = useEngineEventStreamState() === "reconnecting";
  // Subscribe to contribution changes too. The Notes module may be restored
  // after the active event and after capability discovery have already settled.
  useModuleIcons();
  const [closed, setClosed] = useState(false);
  const [disabled, setDisabled] = useState(false);
  const [checking, setChecking] = useState(false);
  const [revision, setRevision] = useState(0);
  const pending = useRef<AbortController | null>(null);
  const [result, setResult] = useState<Result<T> | null>(null);

  function refetch() {
    pending.current?.abort();
    setResult(null);
    setRevision((n) => n + 1);
  }

  useEngineEvents((event) => {
    if (event.vaultId !== engine.vaultId) return;
    if (event.type === "engine.closing") setClosed(true);
    else if (event.type === "plugin.stateChanged") {
      const payload = event.payload as EventPayload<"plugin.stateChanged">;
      if (payload.id !== "notes") return;
      setDisabled(payload.state !== "active");
      setChecking(true);
    } else if (event.type === "entity.changed") {
      const payload = event.payload as EventPayload<"entity.changed">;
      if (payload.kind === "tool-access" || payload.kind === "plugins") setChecking(true);
      else if (payload.kind === "automation-plan" || payload.kind === "automation-occurrence") {
        if (
          payload.sourcePlugin !== "notes" ||
          !matches(
            payload.kind === "automation-plan" ? payload.id : payload.planId,
            payload.kind === "automation-occurrence" ? payload.id : undefined,
          )
        )
          return;
      } else if (payload.kind !== "knowledge-model") return;
    } else if (event.type === "knowledge.policyChanged") {
      // A stream gap can hide the active event. The host still fences Notes
      // until its authoritative plugin list and capability discovery recover.
      setDisabled(false);
      setChecking(true);
    } else return;
    refetch();
  });
  const granted =
    active &&
    !!read &&
    allowed &&
    !closed &&
    !disabled &&
    !reconnecting &&
    engine.endpoint.host.kind === "desktop" &&
    captureTransientIntentSource(engine, "notes").canDeliver();
  const fetching = discovery.isFetching;
  useLayoutEffect(() => {
    if (checking && !fetching) setChecking(false);
  }, [checking, fetching]);

  useLayoutEffect(() => {
    setResult(null);
    if (!granted || checking || !read) return;
    const { canDeliver: current } = captureTransientIntentSource(engine, "notes");
    if (!current()) return;
    const controller = new AbortController();
    pending.current = controller;
    const publish = (data: T | null) => {
      if (!controller.signal.aborted && current()) setResult({ engine, read, current, data });
    };
    void read(engine, controller.signal).then(publish, () => publish(null));
    return () => controller.abort();
  }, [engine, read, granted, checking, revision]);
  const visible = granted && !checking && result?.engine === engine && result.read === read && result.current();
  return {
    allowed: granted,
    isPending: !visible,
    data: visible ? result.data : undefined,
    error: visible && result.data === null,
    refetch,
  };
}
