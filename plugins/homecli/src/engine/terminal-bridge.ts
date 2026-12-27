import { PRE_ATTACH_REJECTED_CODE, PRE_ATTACH_REJECTED_REASON } from "@huhu/contracts/terminal-transport";
import { attachTerminal } from "@huhu/herdr-client";
import { machineTerminalId } from "../shared/machines.js";
import { randomUUID } from "node:crypto";
import type { WebSocket } from "ws";
import type { HerdrCore } from "./herdr-core.js";
import type { SessionsService } from "./sessions.js";
import type { InputOwnership } from "./input-ownership.js";
import type { HcMachines } from "./hc-machines.js";

export type TerminalBridge = (
  sessionId: string,
  ws: WebSocket,
  opts: { cols: number; rows: number; observe: boolean },
) => Promise<boolean>;
export type SessionTerminalBridge = (...args: [...Parameters<TerminalBridge>, signal: AbortSignal]) => Promise<boolean>;

// Client input has a separate budget from server output CREDIT. The soft
// watermarks pause socket reads; the hard limits also cover callbacks already
// buffered by the WebSocket receiver when pause takes effect.
const INPUT_FRAME_BYTES = 1024 * 1024;
const PRE_ATTACH_PAUSE_BYTES = 1024 * 1024;
const PRE_ATTACH_PAUSE_FRAMES = 128;
const PRE_ATTACH_MAX_BYTES = 4 * 1024 * 1024;
const PRE_ATTACH_MAX_FRAMES = 256;

function relayLost(machine: string): (bytes: Buffer) => boolean {
  // HC 0.1.22 leaves the local stream open on a remote line loss and emits this notice before a replacement paint.
  const notice = Buffer.from(`\x18\r\n[line to ${machine} lost; reconnecting...]\r\n`);
  const overlap = notice.length - 1;
  let tail = Buffer.alloc(0);
  return (bytes) => {
    const boundary = Buffer.concat([tail, bytes.subarray(0, overlap)]);
    const found = boundary.includes(notice) || bytes.includes(notice);
    tail = Buffer.from((bytes.length >= overlap ? bytes : boundary).subarray(-overlap));
    return found;
  };
}

type RemoteTerminal = Awaited<ReturnType<HcMachines["terminal"]>>;

/** Ignore inventory rows that no longer identify the bound process. */
export function verifiedTerminalRow<T>(terminal: RemoteTerminal, row: T | undefined) {
  if (!row) return undefined;
  try {
    terminal.verifyTerminal(row);
    return row;
  } catch {
    return undefined;
  }
}
const remoteControl = new WeakMap<
  HcMachines,
  (terminal: RemoteTerminal, controlId: string | undefined, allowUnclaimed: boolean) => boolean
>();

export function hasRemoteTerminalControl(
  machines: HcMachines,
  terminal: RemoteTerminal,
  controlId: string | undefined,
  allowUnclaimed = false,
) {
  return remoteControl.get(machines)?.(terminal, controlId, allowUnclaimed) === true;
}

/**
 * Engine 里的终端桥：WebSocket ↔ Herdr attach。
 * 服务端 → 客户端：二进制 = 终端输出；文本 JSON `{type:"closed",reason}` = 程序结束。
 * 客户端 → 服务端：二进制 = 键盘输入；文本 JSON `{type:"resize",cols,rows}`。
 * 关闭 WebSocket 只是 detach，进程继续运行（可从历史重新打开同一个终端）。
 */
export function createTerminalBridge(d: {
  sessions: SessionsService;
  core: HerdrCore;
  machines?: HcMachines;
  ownership?: InputOwnership;
  signal?: AbortSignal;
}): TerminalBridge & { attachForSession: SessionTerminalBridge } {
  /** 每个会话同一时刻只有一个视图可以输入（ACC-AG-09）：后来的视图自动成为观察者，不能输入、不改变终端尺寸。 */
  const controllers = new Map<string, { ws: WebSocket; id: string; remote?: RemoteTerminal }>();
  if (d.machines)
    remoteControl.set(d.machines, (terminal, controlId, allowUnclaimed) => {
      const lease = controllers.get(terminal.view.id);
      if (allowUnclaimed && !lease && controlId === undefined)
        return (
          !d.signal?.aborted &&
          !terminal.identity.controlled &&
          !terminal.identity.external &&
          d.machines!.allowsInput(terminal.view.id)
        );
      return (
        !!lease?.remote &&
        lease.ws.readyState === lease.ws.OPEN &&
        !d.signal?.aborted &&
        !terminal.identity.controlled &&
        !terminal.identity.external &&
        d.machines!.allowsInput(terminal.view.id) &&
        controlId === lease.id &&
        lease.remote.view.address === terminal.view.address &&
        lease.remote.identity.processGeneration === terminal.identity.processGeneration &&
        lease.remote.identity.pid === terminal.identity.pid
      );
    });
  const demoted = new Map<string, WebSocket[]>(); // 被降级的视图：控制者离开后通知第一个重新连接以接管输入
  const attach = async (
    sessionId: string,
    ws: WebSocket,
    requested: Parameters<TerminalBridge>[2],
    sessionSignal?: AbortSignal,
  ) => {
    const signal = sessionSignal && d.signal ? AbortSignal.any([sessionSignal, d.signal]) : (sessionSignal ?? d.signal);
    if (signal?.aborted) return false;
    const hcTerminal = machineTerminalId.safeParse(sessionId).success;
    const s = hcTerminal ? undefined : d.sessions.find(sessionId);
    if (hcTerminal ? !d.machines : !s?.terminalId) return false;
    const holder = controllers.get(sessionId);
    const taken = holder !== undefined && holder.ws.readyState === holder.ws.OPEN;
    const controlId =
      !s?.controlled &&
      !s?.dispatchOwned &&
      !requested.observe &&
      !taken &&
      (!hcTerminal || d.machines?.allowsInput(sessionId))
        ? randomUUID()
        : undefined;
    const ownership = hcTerminal ? undefined : d.ownership;
    const recoveryOnly = controlId !== undefined && ownership !== undefined && d.sessions.reviewInputPending(sessionId);
    const reconnect = () => {
      if (ws.readyState === ws.OPEN) ws.send(JSON.stringify({ type: "mode", mode: "control-free" }));
    };
    const release = controlId
      ? ownership?.take(sessionId, "manual", controlId, recoveryOnly ? { onReviewRecovered: reconnect } : undefined)
      : undefined;
    const controlsView = controlId !== undefined && (ownership === undefined || release !== undefined);
    const opts = { ...requested, observe: !controlsView || recoveryOnly };
    const lease = controlsView ? { ws, id: controlId } : undefined;
    if (lease) controllers.set(sessionId, lease);
    else if (!requested.observe && ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify({ type: "mode", mode: "observe" })); // 告诉客户端它被降级为观察者
      demoted.set(sessionId, [...(demoted.get(sessionId) ?? []), ws]);
    }
    const releaseControl = () => {
      const remaining = (demoted.get(sessionId) ?? []).filter((x) => x !== ws);
      if (remaining.length) demoted.set(sessionId, remaining);
      else demoted.delete(sessionId); // 不留下空数组映射
      if (!lease || controllers.get(sessionId) !== lease) return;
      controllers.delete(sessionId);
      const promoteNext = () => {
        const next = (demoted.get(sessionId) ?? []).find((x) => x.readyState === x.OPEN);
        if (next) next.send(JSON.stringify({ type: "mode", mode: "control-free" }));
      };
      if (release) release(promoteNext);
      else promoteNext();
    };
    ws.on("close", releaseControl);
    // Local input may arrive before generation verification and attach finish.
    // This queue belongs to this connection only and is never replayed by a new one.
    const queue: { data: Buffer; isBinary: boolean }[] = [];
    let queuedBytes = 0;
    let pausedInput = false;
    const clearPending = () => {
      queue.length = 0;
      queuedBytes = 0;
    };
    const resumeInput = () => {
      if (!pausedInput) return;
      pausedInput = false;
      // A Close handshake still needs socket reads. Never resume a closed
      // socket or a pause which this bridge did not request.
      if (ws.readyState === ws.OPEN || ws.readyState === ws.CLOSING) ws.resume();
    };
    let term: Awaited<ReturnType<typeof attachTerminal>> | null = null;
    const canInput = () =>
      !opts.observe && !!lease && controllers.get(sessionId) === lease && ws.readyState === ws.OPEN && !signal?.aborted;
    const handle = (data: Buffer, isBinary: boolean) => {
      if (!term || !canInput()) return;
      if (isBinary) return data.length <= INPUT_FRAME_BYTES ? term.write(data) : undefined; // 单条输入过大直接忽略（也避免帧编码异常）
      try {
        const m = JSON.parse(data.toString("utf8")) as { type?: string; cols?: number; rows?: number };
        if (m.type === "resize" && Number.isInteger(m.cols) && Number.isInteger(m.rows))
          term.resize(Math.min(500, Math.max(1, m.cols as number)), Math.min(500, Math.max(1, m.rows as number)));
      } catch {
        // 非 JSON 文本帧忽略
      }
    };
    ws.on("error", () => undefined);
    let wsClosed = false;
    let stopWatchingRelay: (() => void) | undefined;
    const revokeRemote = () => {
      if (wsClosed) return;
      wsClosed = true;
      clearPending();
      stopWatchingRelay?.();
      releaseControl();
      term?.close();
      if (ws.readyState === ws.OPEN) ws.close(1011, "Core transport disconnected");
      resumeInput();
    };
    ws.on("message", (data, isBinary) => {
      if (wsClosed || signal?.aborted) return;
      if (!canInput() || (!term && hcTerminal)) return;
      const length = Array.isArray(data) ? data.reduce((total, part) => total + part.byteLength, 0) : data.byteLength;
      if (term && isBinary && length > INPUT_FRAME_BYTES) return;
      if (
        !term &&
        ((isBinary && length > INPUT_FRAME_BYTES) ||
          queue.length >= PRE_ATTACH_MAX_FRAMES ||
          queuedBytes + length > PRE_ATTACH_MAX_BYTES)
      ) {
        // No verified PTY has received these inputs. Reject the entire pending
        // attachment explicitly instead of executing a truncated command.
        wsClosed = true;
        clearPending();
        releaseControl();
        ws.close(PRE_ATTACH_REJECTED_CODE, PRE_ATTACH_REJECTED_REASON);
        resumeInput();
        return;
      }
      const bytes = Buffer.isBuffer(data)
        ? Buffer.from(data)
        : Array.isArray(data)
          ? Buffer.concat(data, length)
          : Buffer.from(new Uint8Array(data));
      if (term) return handle(bytes, isBinary);
      queue.push({ data: bytes, isBinary });
      queuedBytes += length;
      if (
        !pausedInput &&
        !ws.isPaused &&
        (queuedBytes >= PRE_ATTACH_PAUSE_BYTES || queue.length >= PRE_ATTACH_PAUSE_FRAMES)
      ) {
        pausedInput = true;
        ws.pause();
      }
    });
    const onScopeEnd = () => {
      wsClosed = true;
      clearPending();
      stopWatchingRelay?.();
      releaseControl();
      term?.close();
      if (ws.readyState === ws.OPEN) ws.close(1001, sessionSignal?.aborted ? "Web session ended" : "homecli disabled");
      resumeInput();
    };
    signal?.addEventListener("abort", onScopeEnd, { once: true });
    ws.on("close", () => {
      signal?.removeEventListener("abort", onScopeEnd);
      wsClosed = true;
      clearPending();
      pausedInput = false;
      stopWatchingRelay?.();
      term?.close();
    });
    // 发送缓冲超过 4 MiB 时暂停回报 CREDIT（interfaces.md §7）
    let t: Awaited<ReturnType<typeof attachTerminal>>;
    let paintGrid: { cols: number; rows: number } | undefined;
    let remote: RemoteTerminal | undefined;
    let lostRelay: ReturnType<typeof relayLost> | undefined;
    try {
      remote = hcTerminal ? await d.machines!.terminal(sessionId, signal) : undefined;
      if (remote?.view.machineId && !wsClosed) {
        lostRelay = relayLost(remote.view.address.split("/")[0]!);
        stopWatchingRelay = remote.watchRelay?.(revokeRemote);
      }
      const proof = remote ?? d.sessions.terminalAttachment(s!, signal);
      if (!remote) await d.core.ensure(signal);
      if (wsClosed) return true;
      t = await attachTerminal(d.core.endpoint, {
        terminal: remote?.view.address ?? s!.terminalId!,
        // Core treats a zero-sized initial grid as "keep the current PTY size".
        // Set a real size only after the attached process has passed the generation check.
        cols: opts.observe ? opts.cols : 0,
        rows: opts.observe ? opts.rows : 0,
        observe: opts.observe,
        verify: proof.verify,
        verifyTerminal:
          process.platform === "win32" && s?.provider === "shell" && !opts.observe
            ? (terminal) => {
                proof.verifyTerminal(terminal);
                // Core queued the paint on the old grid before we could safely resize.
                const { cols, rows } = terminal as { cols: number; rows: number };
                if (
                  Number.isInteger(cols) &&
                  Number.isInteger(rows) &&
                  cols >= 2 &&
                  cols <= 500 &&
                  rows >= 1 &&
                  rows <= 500
                )
                  paintGrid = { cols, rows };
              }
            : proof.verifyTerminal,
        ...(signal && { signal }),
        canSend: () => ws.bufferedAmount < 4 * 1024 * 1024,
      });
    } catch (error) {
      const disconnected = wsClosed;
      wsClosed = true;
      clearPending();
      signal?.removeEventListener("abort", onScopeEnd);
      stopWatchingRelay?.();
      releaseControl();
      resumeInput();
      if (disconnected) return true;
      throw error;
    }
    if (wsClosed) {
      t.close();
      return true;
    }
    try {
      term = t;
      if (paintGrid && ws.readyState === ws.OPEN) ws.send(JSON.stringify({ type: "shell-paint-grid", ...paintGrid }));
      if (!opts.observe) t.resize(opts.cols, opts.rows);
      t.onData((b) => {
        if (wsClosed || ws.readyState !== ws.OPEN) return;
        if (lostRelay?.(b)) {
          revokeRemote();
          return;
        }
        ws.send(b, { binary: true });
      });
      t.onClose((reason) => {
        if (!wsClosed && ws.readyState === ws.OPEN) {
          // 没有退出原因即 Core 传输丢失（本机受控会话与外部 HC 会话一致）：以异常断开关闭，视图显示断线与「重新附着」，而不是「进程已退出」。
          if (!reason) return ws.close(1011, "Core transport disconnected");
          ws.send(JSON.stringify({ type: "closed", reason }));
          ws.close(1000, "terminal closed");
        }
      });
      if (lease && !opts.observe && remote && controllers.get(sessionId) === lease) Object.assign(lease, { remote });
      if ((release || (remote && lease && !opts.observe)) && ws.readyState === ws.OPEN) {
        ws.send(JSON.stringify({ type: "mode", mode: opts.observe ? "observe" : "control", controlId }));
      }
      for (const m of queue) handle(m.data, m.isBinary);
    } catch (error) {
      // Initial publication or a pending write failed. Some input may already
      // have reached the PTY, so this is the ordinary bridge failure, not the
      // pre-attach rejection. Do not wait for the outer WebSocket close to
      // release our stream/lease or leave callbacks pointing at it.
      wsClosed = true;
      signal?.removeEventListener("abort", onScopeEnd);
      const stop = stopWatchingRelay;
      stopWatchingRelay = undefined;
      const failures = [error];
      for (const dispose of [
        stop,
        releaseControl,
        () => {
          t.close();
          if (term === t) term = null;
        },
      ]) {
        try {
          dispose?.();
        } catch (cleanupError) {
          failures.push(cleanupError);
        }
      }
      if (failures.length > 1) throw new AggregateError(failures, "Terminal bridge cleanup failed");
      throw error;
    } finally {
      clearPending();
      resumeInput();
    }
    return true;
  };
  const bridge: TerminalBridge = (sessionId, ws, requested) => attach(sessionId, ws, requested);
  return Object.assign(bridge, { attachForSession: attach });
}
