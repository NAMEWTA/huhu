import type { IncomingMessage, Server } from "node:http";
import type { Duplex } from "node:stream";
import { isWorkbenchCaller, type Caller, type HuhuEvent } from "@huhu/contracts";
import { WebSocket, WebSocketServer } from "ws";
import type { EventBus } from "../context.js";
import { EventReplay, EVENT_SOCKET_BYTES, eventFrame, type EventFrame } from "./ws-events.js";

export interface WorkbenchStreamPrincipal {
  readonly caller: Caller;
  readonly subject: string;
  readonly signal: AbortSignal;
}

export type TerminalBridge = (
  terminalId: string,
  ws: WebSocket,
  opts: { cols: number; rows: number; observe: boolean; allowHandoff?: boolean },
) => Promise<boolean> | boolean;
export type AuthenticatedTerminalBridge = (
  ...args: [...Parameters<TerminalBridge>, principal: WorkbenchStreamPrincipal]
) => ReturnType<TerminalBridge>;

interface StreamOptions {
  events: EventBus;
  terminal?: AuthenticatedTerminalBridge;
  authorize(
    req: IncomingMessage,
    terminal: boolean,
  ): (Omit<WorkbenchStreamPrincipal, "subject"> & { subject?: string }) | { status: number };
  authorizeTerminal?(terminalId: string, principal: WorkbenchStreamPrincipal): boolean;
  bearerProtocol?: boolean;
  filterEvent?(caller: Caller, event: HuhuEvent, principal: WorkbenchStreamPrincipal): HuhuEvent | null;
}

export const REPLAY_GRACE_MS = 1000;
type EventJournal = {
  clients: Set<WebSocket>;
  expiry?: NodeJS.Timeout | undefined;
  principal: WorkbenchStreamPrincipal;
  replay: EventReplay;
  dispose?(): void;
};
const journalKey = ({ caller, signal }: WorkbenchStreamPrincipal) => (caller === "desktop" ? caller : signal);

/**
 * /ws/events returns raw workbench events to desktop or invited Web sessions.
 * Listeners validate their own origin and credential. Revocation terminates all
 * sockets for that credential. Reconnect sends lastSeq/epoch; the listener
 * requests a fresh snapshot if replay is unavailable or exceeds one send budget.
 */
export function attachWorkbenchStreams(server: Server, options: StreamOptions) {
  const replay = new EventReplay();
  const eventClients = new Map<WebSocket, WorkbenchStreamPrincipal>();
  let closed = false;
  let idle: NodeJS.Timeout | undefined;
  const active = new Set<EventJournal>();
  const scoped = new Map<ReturnType<typeof journalKey>, EventJournal>();
  const credentials = new Map<AbortSignal, { clients: Set<WebSocket>; revoke: () => void }>();
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 2 * 1024 * 1024,
    handleProtocols: (protocols) =>
      options.bearerProtocol ? ([...protocols].find((p) => p.startsWith("bearer.")) ?? false) : false,
  });
  const send = (ws: WebSocket, frame: EventFrame) => {
    if (ws.readyState !== WebSocket.OPEN) return;
    if (ws.bufferedAmount + frame.bytes > EVENT_SOCKET_BYTES) {
      // Termination sheds queued bytes immediately. Reconnect can resume with
      // lastSeq/epoch, or fetch a snapshot if the backlog no longer fits.
      ws.terminate();
      return;
    }
    ws.send(frame.text);
  };
  const resync = (journal: EventReplay) => eventFrame({ type: "resync", seq: journal.lastSeq, epoch: journal.epoch });
  const project = (principal: WorkbenchStreamPrincipal, event: HuhuEvent): HuhuEvent | null => {
    if (principal.signal.aborted) return null;
    try {
      return options.filterEvent ? options.filterEvent(principal.caller, event, principal) : event;
    } catch {
      return null;
    }
  };
  const canAttachTerminal = (id: string, principal: WorkbenchStreamPrincipal) => {
    try {
      return !principal.signal.aborted && (options.authorizeTerminal?.(id, principal) ?? true);
    } catch {
      return false;
    }
  };
  const unsubscribe = options.events.subscribe((event) => {
    if (!options.filterEvent) {
      if (!eventClients.size && !idle) return;
      const { frame } = replay.push(event);
      for (const [ws, p] of eventClients) if (!p.signal.aborted) send(ws, frame ?? resync(replay));
      return;
    }
    const reset =
      event.type === "knowledge.policyChanged" ||
      (event.type === "plugin.stateChanged" && (event.payload as { id?: string }).id === "notes");
    for (const scope of active) {
      if (scope.principal.signal.aborted) {
        const replacement = Array.from(scope.clients, (ws) => eventClients.get(ws)).find((p) => p && !p.signal.aborted);
        if (!replacement) continue;
        scope.principal = replacement;
      }
      const filtered = project(scope.principal, event);
      if (!filtered && !reset) continue;
      if (reset) scope.replay = new EventReplay();
      const journal = scope.replay;
      const frame = reset ? resync(journal) : (journal.push(filtered!).frame ?? resync(journal));
      for (const ws of scope.clients) if (!eventClients.get(ws)?.signal.aborted) send(ws, frame);
    }
  });

  const upgrade = (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    const reject = (status: number) => socket.end(`HTTP/1.1 ${status} Rejected\r\nConnection: close\r\n\r\n`);
    // 只解释本监听器的 absolute-path 目标。
    if (!req.url?.startsWith("/") || req.url.startsWith("//")) return reject(404);
    const url = new URL(`http://127.0.0.1${req.url}`);
    const terminalId = /^\/ws\/terminal\/([A-Za-z0-9._-]{1,64})$/.exec(url.pathname)?.[1];
    if (url.pathname !== "/ws/events" && !(terminalId && options.terminal)) return reject(404);
    const admitted = options.authorize(req, terminalId !== undefined);
    if ("status" in admitted) return reject(admitted.status);
    if (admitted.signal.aborted) return reject(401);
    if (!isWorkbenchCaller(admitted.caller)) return reject(403);
    const principal = { ...admitted, subject: admitted.subject ?? admitted.caller };
    if (terminalId && !canAttachTerminal(terminalId, principal)) return reject(404);

    wss.handleUpgrade(req, socket, head, (ws) => {
      const { signal } = principal;
      let credential = credentials.get(signal);
      if (!credential) {
        const clients = new Set<WebSocket>();
        const revoke = () => {
          for (const client of clients) client.terminate();
        };
        credential = { clients, revoke };
        credentials.set(signal, credential);
        signal.addEventListener("abort", revoke, { once: true });
      }
      const { clients, revoke } = credential;
      clients.add(ws);
      ws.on("error", () => undefined);
      ws.once("close", () => {
        clients.delete(ws);
        eventClients.delete(ws);
        if (clients.size === 0) {
          credentials.delete(signal);
          signal.removeEventListener("abort", revoke);
        }
      });
      if (signal.aborted) {
        ws.terminate();
        return;
      }

      const terminal = options.terminal;
      if (terminalId && terminal) {
        const dims = (name: string, fallback: number) =>
          Math.min(500, Math.max(1, Math.trunc(Number(url.searchParams.get(name))) || fallback));
        void Promise.resolve()
          .then(() => {
            if (ws.readyState !== WebSocket.OPEN || signal.aborted) return true;
            if (!canAttachTerminal(terminalId, principal)) return false;
            return terminal(
              terminalId,
              ws,
              {
                cols: dims("cols", 80),
                rows: dims("rows", 24),
                observe: url.searchParams.get("mode") === "observe",
                ...(principal.caller === "desktop" && { allowHandoff: true }),
              },
              principal,
            );
          })
          .then((ok) => {
            if (!ok) ws.close(4404, "会话不存在");
          })
          .catch(() => ws.close(1011, "终端桥接失败"));
        return;
      }

      eventClients.set(ws, principal);
      let journal = replay;
      if (options.filterEvent) {
        const key = journalKey(principal);
        let current = scoped.get(key);
        if (!current) {
          const created: EventJournal = { principal, replay: new EventReplay(), clients: new Set() };
          scoped.set(key, created);
          if (key !== "desktop") {
            const forget = () => {
              clearTimeout(created.expiry);
              active.delete(created);
              created.replay.releaseFrames();
              scoped.delete(key);
            };
            signal.addEventListener("abort", forget, { once: true });
            created.dispose = () => signal.removeEventListener("abort", forget);
          }
          current = created;
        }
        const scope = current;
        clearTimeout(scope.expiry);
        scope.clients.add(ws);
        scope.principal = principal;
        active.add(scope);
        journal = scope.replay;
        ws.once("close", () => {
          scope.clients.delete(ws);
          if (closed || scope.clients.size || !active.has(scope)) return;
          scope.expiry = setTimeout(() => {
            active.delete(scope);
            scope.replay.expire();
          }, REPLAY_GRACE_MS).unref();
        });
      } else {
        clearTimeout(idle);
        idle = undefined;
        ws.once("close", () => {
          if (!closed && !eventClients.size)
            idle = setTimeout(() => {
              idle = undefined;
              replay.expire();
            }, REPLAY_GRACE_MS).unref();
        });
      }
      const last = url.searchParams.get("lastSeq");
      const epoch = url.searchParams.get("epoch");
      if (last === null) {
        send(ws, eventFrame({ type: "hello", seq: journal.lastSeq, epoch: journal.epoch }));
      } else {
        const result =
          epoch !== null && epoch !== journal.epoch ? { resync: true as const } : journal.since(Number(last));
        if (result.resync) return send(ws, resync(journal));
        const frames: EventFrame[] = [];
        let bytes = 0;
        for (const { seq, event, frame } of result.events) {
          const visible = project(principal, event);
          if (!visible) return send(ws, resync(journal));
          const authorized = visible === event ? frame : eventFrame({ seq, ...visible });
          bytes += authorized.bytes;
          if (bytes > EVENT_SOCKET_BYTES) return send(ws, resync(journal));
          frames.push(authorized);
        }
        for (const frame of frames) send(ws, frame);
      }
    });
  };
  server.on("upgrade", upgrade);

  return {
    replay,
    activeConnections: () => wss.clients.size,
    close: () => {
      server.off("upgrade", upgrade);
      unsubscribe();
      closed = true;
      clearTimeout(idle);
      replay.releaseFrames();
      active.clear();
      for (const scope of scoped.values()) {
        clearTimeout(scope.expiry);
        scope.replay.releaseFrames();
        scope.dispose?.();
      }
      scoped.clear();
      for (const ws of wss.clients) ws.terminate();
      wss.close();
    },
  };
}
