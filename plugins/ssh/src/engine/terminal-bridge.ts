import type { HuhuApi, PublicTerminalAccess, WebSessionPrincipal } from "@huhu/kernel";
import type { WebSocket } from "ws";
import { z } from "zod";
import type { SshManager } from "./manager.js";
import { MAX_WORKSPACE_PANES } from "../shared/workspace.js";

export type SshTerminalAttacher = Pick<SshManager, "attachShell">["attachShell"];
export type SshWebPrincipalLookup = (caller: string, subject: string) => WebSessionPrincipal | null;
export const SSH_PUBLIC_TERMINAL_ACCESS = "publicTerminalAccess:ssh";
type View = { cols: number; rows: number; observe: boolean; allowHandoff?: boolean };
const HandoffId = z.uuidv4();
type Claim = { socket: WebSocket; resize(): void };
type Member = { source: WebSocket; claim?: Claim };
type Handoff = { id: string; size: number; members: Map<string, Member>; expiry: ReturnType<typeof setTimeout> };
const maxBufferedOutput = 4 * 1024 * 1024;
const outputHighWater = 512 * 1024;
const outputLowWater = 128 * 1024;
const size = (point: number, min: number, max: number) => Math.min(max, Math.max(min, point));
const message = (socket: WebSocket, payload: object) => {
  if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(payload));
};

export function makeSshTerminalBridge(attachShell: SshTerminalAttacher) {
  const controllers = new Map<string, WebSocket>();
  const waiting = new Map<string, Set<WebSocket>>();
  const handoffs = new Map<string, Handoff>();
  const prepared = new Map<string, Handoff>();
  const active = new Map<WebSocket, Handoff>();
  const outputRoles = new Map<WebSocket, (controls: boolean) => void>();
  let nextOutputGeneration = 0;

  function mode(socket: WebSocket, value: "control" | "observe" | "control-free") {
    outputRoles.get(socket)?.(value === "control");
    message(socket, { type: "mode", mode: value });
  }

  function clearHandoff(group: Handoff) {
    clearTimeout(group.expiry);
    handoffs.delete(group.id);
    for (const shell of group.members.keys()) if (prepared.get(shell) === group) prepared.delete(shell);
  }

  function release(shell: string, socket: WebSocket, origin?: WebSocket) {
    if (controllers.get(shell) !== socket) return;
    controllers.delete(shell);
    if (origin && origin.readyState === origin.OPEN) {
      controllers.set(shell, origin);
      mode(origin, "control");
    } else {
      const next = [...(waiting.get(shell) ?? [])].find((candidate) => candidate.readyState === candidate.OPEN);
      if (next) mode(next, "control-free");
    }
  }

  function restore(group: Handoff) {
    for (const [shell, { source, claim }] of group.members) {
      if (!claim) continue;
      active.delete(claim.socket);
      release(shell, claim.socket, source);
    }
    for (const { claim } of group.members.values()) {
      if (claim && claim.socket.readyState === claim.socket.OPEN) claim.socket.close(1000, "handoff ended");
    }
  }
  return async (shellId: string, socket: WebSocket, request: View) => {
    const holder = controllers.get(shellId);
    const controls = !request.observe && (!holder || holder.readyState !== holder.OPEN);
    let overflowed = false;
    let controlling = controls;
    let generation = 0;
    let sent = 0;
    let acknowledged = 0;
    let paused = false;
    const updateBackpressure = () => {
      const pending = sent - acknowledged;
      const next = controlling && (paused ? pending > outputLowWater : pending >= outputHighWater);
      if (next === paused) return;
      paused = next;
      attachment?.setOutputPaused(paused);
    };
    const resetWindow = (canPause: boolean) => {
      controlling = canPause;
      generation = ++nextOutputGeneration;
      message(socket, { type: "output-window", generation, position: sent });
    };
    resetWindow(controls);
    const attachment = attachShell(shellId, {
      onGap: () => message(socket, { type: "output-gap" }),
      onData: (data) => {
        if (overflowed || socket.readyState !== socket.OPEN) return;
        if (Math.max(socket.bufferedAmount, sent - acknowledged) + data.length > maxBufferedOutput) {
          overflowed = true;
          // Replay may call onData before attachShell returns its detach handle.
          queueMicrotask(() => socket.terminate());
          return;
        }
        sent += data.length;
        socket.send(data, { binary: true });
        if (controlling && !paused && sent - acknowledged >= outputHighWater) queueMicrotask(updateBackpressure);
      },
      onEnd: () => {
        if (controllers.get(shellId) === socket) controllers.delete(shellId);
        const pending = prepared.get(shellId);
        if (pending) clearHandoff(pending);
        waiting.delete(shellId);
        message(socket, { type: "closed", reason: { reason: "exited" } });
        if (socket.readyState === socket.OPEN) socket.close(1000, "shell ended");
      },
    });
    if (!attachment) return false;
    if (overflowed) {
      attachment.detach();
      return true;
    }
    outputRoles.set(socket, (canPause) => {
      resetWindow(canPause);
      updateBackpressure();
    });
    if (controls) {
      controllers.set(shellId, socket);
      mode(socket, "control");
      attachment.resize(size(request.cols, 1, 500), size(request.rows, 1, 300));
    } else if (!request.observe) {
      mode(socket, "observe");
      const views = waiting.get(shellId) ?? new Set<WebSocket>();
      views.add(socket);
      waiting.set(shellId, views);
    }

    socket.on("error", () => undefined);
    socket.on("message", (data, binary) => {
      if (overflowed || socket.readyState !== socket.OPEN) return;
      const source = controllers.get(shellId);
      if (binary) {
        if (source !== socket) return;
        const bytes = Array.isArray(data) ? Buffer.concat(data) : Buffer.from(data as Buffer);
        if (bytes.length) attachment.write(bytes);
        return;
      }
      try {
        const event = JSON.parse(String(data)) as {
          type?: string;
          cols?: number;
          rows?: number;
          id?: string;
          members?: number;
          generation?: number;
          position?: number;
        };
        const { cols, rows } = event;
        if (event.type === "output-ack") {
          const { position } = event;
          if (
            event.generation === generation &&
            position !== undefined &&
            Number.isSafeInteger(position) &&
            position > acknowledged &&
            position <= sent
          ) {
            acknowledged = position;
            updateBackpressure();
          }
          return;
        }
        if (
          request.allowHandoff &&
          event.type === "prepare-handoff" &&
          source === socket &&
          HandoffId.safeParse(event.id).success
        ) {
          const id = event.id!;
          const count = event.members ?? 1;
          if (!Number.isInteger(count) || count < 1 || count > MAX_WORKSPACE_PANES || active.has(source)) return;
          const old = prepared.get(shellId);
          if (old && old.id !== id) clearHandoff(old);
          let group = handoffs.get(id);
          if (!group) {
            const expiry = setTimeout(() => clearHandoff(group!), 20_000);
            expiry.unref();
            group = { id, size: count, members: new Map(), expiry };
            handoffs.set(id, group);
          }
          if (group.size !== count || (!group.members.has(shellId) && group.members.size >= group.size)) return;
          if (!group.members.has(shellId)) group.members.set(shellId, { source });
          prepared.set(shellId, group);
          message(socket, { type: "handoff-prepared", id: event.id });
          return;
        }
        if (request.allowHandoff && request.observe && event.type === "claim-handoff") {
          const group = prepared.get(shellId);
          const member = group?.members.get(shellId);
          if (
            !source ||
            !group ||
            !member ||
            member.claim ||
            member.source !== source ||
            group.id !== event.id ||
            source.readyState !== source.OPEN
          ) {
            socket.close(4403, "原终端未授权输入交接");
            return;
          }
          member.claim = {
            socket,
            resize: () => attachment.resize(size(request.cols, 1, 500), size(request.rows, 1, 300)),
          };
          if (group.members.size !== group.size || [...group.members.values()].some(({ claim }) => !claim)) return;
          clearHandoff(group);
          const members = [...group.members];
          if (
            members.some(
              ([shell, { source: origin, claim }]) =>
                origin.readyState !== origin.OPEN ||
                controllers.get(shell) !== origin ||
                claim!.socket.readyState !== claim!.socket.OPEN,
            )
          ) {
            for (const [, { claim }] of members) claim!.socket.close(4403, "原工作区已变更");
            return;
          }
          for (const [shell, { claim }] of members) {
            controllers.set(shell, claim!.socket);
            active.set(claim!.socket, group);
          }
          for (const [, { source: origin, claim }] of members) {
            mode(origin, "observe");
            mode(claim!.socket, "control");
            if (group.size === 1) claim!.resize();
          }
          return;
        }
        if (source !== socket) return;
        if (event.type === "resize" && Number.isInteger(cols) && Number.isInteger(rows) && cols! > 0 && rows! > 0) {
          attachment.resize(size(cols!, 1, 500), size(rows!, 1, 300));
        }
      } catch {
        // Text frames outside the terminal protocol carry no input.
      }
    });
    socket.once("close", () => {
      outputRoles.delete(socket);
      controlling = false;
      attachment.detach();
      const pending = prepared.get(shellId);
      const member = pending?.members.get(shellId);
      if (pending && (member?.source === socket || member?.claim?.socket === socket)) clearHandoff(pending);
      const views = waiting.get(shellId);
      views?.delete(socket);
      if (!views?.size) waiting.delete(shellId);
      const group = active.get(socket);
      if (group) restore(group);
      else release(shellId, socket);
    });
    return true;
  };
}

export function registerSshTerminalBridge(
  api: HuhuApi,
  manager: SshManager,
  webPrincipal?: SshWebPrincipalLookup,
): void {
  const bridge = makeSshTerminalBridge((id, view) => manager.attachShell(id, view));
  api.provide("terminalBridge:ssh", bridge);
  if (!webPrincipal) return;

  const ownerOf: PublicTerminalAccess["ownerOf"] = (id, viewer) => {
    const owner = manager.workbenchShellOwner(id);
    if (
      !owner ||
      owner.caller !== viewer.caller ||
      owner.subject !== viewer.subject ||
      owner.signal !== viewer.signal ||
      viewer.signal.aborted
    )
      return undefined;
    if (webPrincipal(owner.caller, owner.subject) !== owner) return undefined;
    return { caller: owner.caller, subject: owner.subject };
  };
  const access: PublicTerminalAccess = {
    ownerOf,
    bridge(id, socket, view, viewer) {
      if (!ownerOf(id, viewer)) return false;
      return bridge(id, socket, { ...view, allowHandoff: false });
    },
  };
  api.provide(SSH_PUBLIC_TERMINAL_ACCESS, access);
}
