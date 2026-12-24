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
const journalKey = ({ caller, subject, signal }: WorkbenchStreamPrincipal) => (caller === "desktop" ? subject : signal);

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
  const resync = (journal: EventReplay, gap = false) =>
    eventFrame({ type: "resync", seq: journal.lastSeq, epoch: journal.epoch, ...(gap && { reason: "history-gap" }) });
  const project = (principal: WorkbenchStreamPrincipal, event: HuhuEvent): HuhuEvent | null | undefined => {
    if (principal.signal.aborted) return null;
    try {
      return options.filterEvent ? options.filterEvent(principal.caller, event, principal) : event;
    } catch {
      // A failed projection cannot certify that the event was invisible.
      return undefined;
    }
  };
  const resetScope = (scope: EventJournal) => {
    scope.replay = new EventReplay();
    const frame = resync(scope.replay);
    for (const ws of scope.clients) if (!eventClients.get(ws)?.signal.aborted) send(ws, frame);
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
    // Idle journals retain no history, but must still invalidate the authorization epoch.
    if (reset) for (const scope of scoped.values()) if (!active.has(scope)) resetScope(scope);
    for (const scope of active) {
      if (scope.principal.signal.aborted) {
        const replacement = Array.from(scope.clients, (ws) => eventClients.get(ws)).find((p) => p && !p.signal.aborted);
        if (!replacement) {
          if (reset) resetScope(scope);
          else scope.replay.expire();
          active.delete(scope);
          continue;
        }
        scope.principal = replacement;
      }
      const filtered = project(scope.principal, event);
      if (reset || filtered === undefined) {
        resetScope(scope);
        continue;
      }
      if (!filtered) continue;
      const journal = scope.replay;
      const frame = journal.push(filtered).frame ?? resync(journal);
      for (const ws of scope.clients) if (!eventClients.get(ws)?.signal.aborted) send(ws, frame);
    }
  });

  // HTTP 与 WS 共用同一份经过主体过滤的日志。读开始前订阅，避免把读取期间的变更算进快照。
  function activate(principal: WorkbenchStreamPrincipal) {
    const key = journalKey(principal);
    let current = scoped.get(key);
    if (!current) {
      const created: EventJournal = { principal, replay: new EventReplay(), clients: new Set() };
      scoped.set(key, created);
      if (typeof key !== "string") {
        const forget = () => {
          clearTimeout(created.expiry);
          active.delete(created);
          created.replay.releaseFrames();
          scoped.delete(key);
        };
        key.addEventListener("abort", forget, { once: true });
        created.dispose = () => key.removeEventListener("abort", forget);
      }
      current = created;
    }
    const scope = current;
    clearTimeout(scope.expiry);

    scope.principal = principal;
    active.add(scope);
    return scope;
  }
  function releaseWhenIdle(scope: EventJournal, delay: number) {
    if (closed || scope.clients.size || !active.has(scope)) return;
    scope.expiry = setTimeout(() => {
      active.delete(scope);
      scope.replay.expire();
    }, delay).unref();
  }
  function watermark(principal: WorkbenchStreamPrincipal) {
    if (closed || !options.filterEvent || principal.signal.aborted || !isWorkbenchCaller(principal.caller)) return;
    const scope = activate(principal);
    releaseWhenIdle(scope, 30_000);
    return { epoch: scope.replay.epoch, seq: scope.replay.lastSeq };
  }

  // Application frames (unlike WS ping/pong) let a suspended renderer detect a stale connection.
  const heartbeat = setInterval(() => {
    for (const scope of active) {
      if (!scope.clients.size) continue;
      const { epoch, lastSeq: seq } = scope.replay;
      const frame = eventFrame({ type: "heartbeat", epoch, seq, serverNowMs: Date.now() });
      for (const ws of scope.clients) if (!eventClients.get(ws)?.signal.aborted) send(ws, frame);
    }
  }, 15_000).unref();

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
        const scope = activate(principal);
        scope.clients.add(ws);
        journal = scope.replay;
        ws.once("close", () => {
          scope.clients.delete(ws);
          releaseWhenIdle(scope, REPLAY_GRACE_MS);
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
        const cursor = Number(last);
        if (
          !/^(0|[1-9]\d*)$/.test(last) ||
          !Number.isSafeInteger(cursor) ||
          (epoch !== null && epoch !== journal.epoch)
        )
          return send(ws, resync(journal));
        const result = journal.since(cursor);
        if (result.resync)
          return send(
            ws,
            resync(journal, !!options.filterEvent && epoch === journal.epoch && cursor < journal.lastSeq),
          );
        const frames: EventFrame[] = [];
        let bytes = 0;
        for (const { seq, event, frame } of result.events) {
          const visible = project(principal, event);
          if (visible === undefined) {
            const scope = scoped.get(journalKey(principal));
            if (scope) return resetScope(scope);
          }
          if (!visible) return send(ws, resync(journal));
          const authorized = visible === event ? frame : journal.frame(seq, visible);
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
    watermark,
    activeConnections: () => wss.clients.size,
    close: () => {
      server.off("upgrade", upgrade);
      unsubscribe();
      closed = true;
      clearInterval(heartbeat);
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
