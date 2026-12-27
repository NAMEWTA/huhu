import { ActionMenuButton, type ActionMenuEntry } from "@huhu/ui";
import { useEngine } from "@huhu/workbench";
import { Bookmark } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { FileSession } from "../shared/files.js";

// Paths stay in the reporting menu. Other local menus hear only that they should re-read.
const listeners = new WeakMap<object, Set<(host: string, sender: object) => void>>();
function readPaths(raw: unknown): string[] {
  const paths = (raw as { paths?: unknown } | null)?.paths;
  if (
    !Array.isArray(paths) ||
    paths.length > 128 ||
    !paths.every((p): p is string => typeof p === "string" && p.startsWith("/") && !p.includes("\0")) ||
    new Set(paths).size !== paths.length
  )
    throw new Error("无效的书签回执");
  return paths;
}
type View = { owner: object; kind: "ready" | "saving"; paths: string[] } | { owner: object; kind: "error" };
export function SftpBookmarksMenu({
  session,
  cwd,
  active,
  navigate,
  onNotice,
}: {
  session: FileSession;
  cwd: string;
  active: boolean;
  navigate(path: string): void;
  onNotice(message: string | null): void;
}) {
  const engine = useEngine();
  const available = active && !!cwd && session.state === "ready" && session.source !== "external";
  const { fileSessionId, hostId } = session;
  const owner = useMemo(
    () => ({}),
    [engine, engine.vaultId, engine.connectionGeneration, fileSessionId, hostId, session.connectionId, available],
  );
  const current = useRef<{ owner: object; cwd: string } | null>(null);
  const [view, setView] = useState<View | null>(null);
  const reading = useRef<AbortController | null>(null);
  const writing = useRef<AbortController | null>(null);
  const refreshAfterWrite = useRef<object | null>(null);
  useLayoutEffect(() => {
    current.current = available ? { owner, cwd } : null;
    return () => {
      if (current.current?.owner === owner) current.current = null;
    };
  }, [owner, cwd, available]);
  const refresh = useCallback(() => {
    if (current.current?.owner !== owner) return;
    if (writing.current) {
      refreshAfterWrite.current = owner;
      return;
    }
    reading.current?.abort();
    const ticket = new AbortController();
    reading.current = ticket;
    void engine
      .call<unknown>("ssh.fileSessions.bookmarks.get", { fileSessionId }, { signal: ticket.signal })
      .then((data) => {
        if (ticket.signal.aborted || current.current?.owner !== owner || reading.current !== ticket) return;
        setView({ owner, kind: "ready", paths: readPaths(data) });
        onNotice(null);
      })
      .catch(() => {
        if (!ticket.signal.aborted && current.current?.owner === owner && reading.current === ticket)
          setView({ owner, kind: "error" });
      })
      .finally(() => {
        if (reading.current === ticket) reading.current = null;
      });
  }, [engine, fileSessionId, owner, onNotice]);
  useEffect(() => {
    if (!available) return;
    const peers = listeners.get(engine) ?? new Set<(host: string, sender: object) => void>();
    listeners.set(engine, peers);
    const changed = (host: string, sender: object) => {
      if (host === hostId && sender !== owner) refresh();
    };
    peers.add(changed);
    window.addEventListener("focus", refresh);
    refresh();
    return () => {
      peers.delete(changed);
      if (!peers.size) listeners.delete(engine);
      window.removeEventListener("focus", refresh);
      reading.current?.abort();
      reading.current = null;
      writing.current?.abort();
      writing.current = null;
      if (refreshAfterWrite.current === owner) refreshAfterWrite.current = null;
    };
  }, [available, engine, hostId, owner, refresh]);
  const displayed = available && view?.owner === owner ? view : null;
  const paths = displayed && displayed.kind !== "error" ? displayed.paths : [];
  const change = async (present: boolean) => {
    if (
      current.current?.owner !== owner ||
      current.current.cwd !== cwd ||
      displayed?.kind !== "ready" ||
      writing.current
    )
      return;
    reading.current?.abort();
    reading.current = null;
    const ticket = new AbortController();
    writing.current = ticket;
    setView({ owner, kind: "saving", paths });
    try {
      const result = await engine.call<unknown>(
        "ssh.fileSessions.bookmarks.set",
        { fileSessionId, path: cwd, present },
        { write: true, signal: ticket.signal },
      );
      if (ticket.signal.aborted || current.current?.owner !== owner || writing.current !== ticket) return;
      setView({ owner, kind: "ready", paths: readPaths(result) });
      for (const fn of listeners.get(engine) ?? []) fn(hostId, owner);
    } catch {
      if (!ticket.signal.aborted && current.current?.owner === owner && writing.current === ticket) {
        setView({ owner, kind: "error" });
        onNotice("未能确认书签是否已保存，请重新读取后重试。");
      }
    } finally {
      if (writing.current === ticket) {
        writing.current = null;
        if (refreshAfterWrite.current === owner) {
          refreshAfterWrite.current = null;
          if (current.current?.owner === owner) refresh();
        }
      }
    }
  };
  const entries: ActionMenuEntry[] =
    displayed?.kind === "error"
      ? [{ label: "重新读取该主机的书签", run: refresh }]
      : [
          {
            label: paths.includes(cwd) ? "删除当前目录书签" : "添加当前目录书签",
            disabled: displayed?.kind !== "ready",
            run: () => void change(!paths.includes(cwd)),
          },
          ...(!displayed ? [{ heading: "正在读取本机书签…" }] : []),
          ...(paths.length
            ? [
                "separator" as const,
                ...paths.map((p) => ({
                  label: p,
                  disabled: displayed?.kind !== "ready",
                  run: () => {
                    if (current.current?.owner === owner) navigate(p);
                  },
                })),
              ]
            : []),
        ];
  return (
    <ActionMenuButton
      label="书签"
      icon={Bookmark}
      controlSize="standard"
      align="start"
      disabled={!available}
      entries={entries}
    />
  );
}
