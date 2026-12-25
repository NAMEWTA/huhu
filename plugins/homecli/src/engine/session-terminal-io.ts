import { HuhuError, errors } from "@huhu/contracts";
import type { HerdrClient } from "@huhu/herdr-client";
import { interruptTerminal, sameCore, sameProcess, type ProcessBinding, type Terminal } from "./launch-binding.js";
import { sessionGeneration, type SessionRecord, type SessionsDeps, type TerminalSnapshot } from "./session-record.js";
import type { SessionStore } from "./session-store.js";

interface TerminalIoPort {
  snapshot(observer?: HerdrClient, ownOnly?: boolean): Promise<TerminalSnapshot>;
  verifyTerminal(session: SessionRecord, terminal: Terminal): ProcessBinding | null;
  verifiedTerminal(
    session: SessionRecord,
    observer?: HerdrClient,
  ): Promise<{ client: HerdrClient; terminal: Terminal }>;
}

/** Commands/output use the same original process-verification owner and same input ownership. */
export class SessionTerminalIo {
  constructor(
    private readonly d: SessionsDeps,
    private readonly store: SessionStore,
    private readonly terminal: TerminalIoPort,
  ) {}

  async workspaceTerminalFacts(spaceId: string) {
    const records = this.store.list(spaceId);
    const snapshot = records.some((record) => record.terminalId && record.state !== "exited")
      ? await this.terminal.snapshot(undefined, false)
      : null;
    const available = snapshot?.kind === "available" && snapshot.terminals.length <= 4096 ? snapshot : null;
    const terminals = new Map(available?.terminals.map((terminal) => [terminal.address, terminal]));
    const roots = new Map(
      records.map((record) => {
        const attempt = record.launchReceipt?.attempt;
        const terminal = record.terminalId ? terminals.get(record.terminalId) : undefined;
        const process =
          available &&
          terminal &&
          attempt?.binding &&
          sameCore(attempt.core, available.core) &&
          this.terminal.verifyTerminal(
            record,
            terminal.state === "finished" && terminal.pid == null
              ? { ...terminal, pid: attempt.binding.pid }
              : terminal,
          );
        return [
          record.id,
          {
            record,
            terminal: process && attempt?.binding && sameProcess(attempt.binding, process) ? terminal : undefined,
            generation: sessionGeneration(record),
          },
        ] as const;
      }),
    );
    return { client: available?.client, terminals, roots };
  }

  workspaceControl(id: string, controlId?: string): "manual" | "task" | "observer" {
    const record = this.store.list().find((session) => session.id === id);
    const ownership = this.d.inputOwnership;
    if (!record) return "observer";
    if (record.controlled || record.dispatchOwned || ownership?.hasTask(id)) return "task";
    return ownership?.allowsWorkspaceControl(id, controlId) !== false ? "manual" : "observer";
  }

  workspaceChildControlled(address: string, controls?: Record<string, string>) {
    return this.store
      .list()
      .some(
        (record) =>
          record.terminalId === address && this.workspaceControl(record.id, controls?.[record.id]) !== "manual",
      );
  }

  async terminalClient(session: SessionRecord, observer?: HerdrClient): Promise<HerdrClient> {
    const { client } = await this.terminal.verifiedTerminal(session, observer);
    this.d.signal?.throwIfAborted();
    return client;
  }

  async observeStatus(id: string): Promise<"running" | "waiting_input" | "completed" | "failed" | "unknown"> {
    const session = this.store.list().find((record) => record.id === id);
    if (!session) return "unknown";
    if (session.state === "failed") return "failed";
    if (session.state === "exited" && !session.error && session.exitedAt)
      return session.exitCode ? "failed" : "completed";
    const current = await this.terminal.verifiedTerminal(session).catch(() => null);
    if (!current) return "unknown";
    const { terminal } = current;
    if (terminal.state === "finished" || terminal.finished_ms != null)
      return terminal.exit_code ? "failed" : "completed";
    if (terminal.state !== "live") return "unknown";
    return this.store.get(id).waiting?.active ? "waiting_input" : "running";
  }

  private async controlTerminal(
    session: SessionRecord,
    method: "terminal.interrupt" | "terminal.kill",
    generation?: string,
    controlId?: string,
  ): Promise<void> {
    if (!session.terminalId) throw errors.invalidInput("会话没有终端");
    if (generation !== undefined && sessionGeneration(session) !== generation)
      throw new HuhuError("VERSION_CONFLICT", "会话进程代次已变化");
    if (this.d.inputOwnership?.hasTask(session.id)) throw errors.invalidInput("该会话由任务持有输入权");
    const client = await this.terminalClient(session);
    this.d.signal?.throwIfAborted();
    if (this.d.inputOwnership?.hasTask(session.id)) throw errors.invalidInput("该会话由任务持有输入权");
    if (controlId !== undefined && this.workspaceControl(session.id, controlId) !== "manual")
      throw errors.permissionDenied("原终端的输入控制权已变化");
    if (generation !== undefined && sessionGeneration(this.store.get(session.id)) !== generation)
      throw new HuhuError("VERSION_CONFLICT", "会话进程代次已变化");
    const release = generation === undefined ? undefined : this.d.inputOwnership?.take(session.id, "manual");
    if (generation !== undefined && this.d.inputOwnership && !release)
      throw errors.invalidInput("该会话的输入权当前已被占用");
    try {
      if (method === "terminal.interrupt") await interruptTerminal(client, session.terminalId);
      else await client.call(method, { terminal: session.terminalId });
    } finally {
      release?.();
    }
  }

  async output(id: string, lines = 200, observer?: HerdrClient): Promise<{ text: string; complete: boolean }> {
    const s = this.store.get(id);
    if (!s.terminalId) throw errors.invalidInput("会话没有终端");
    const r = await (
      await this.terminalClient(s, observer)
    ).call<{ text?: string; screen?: string; history?: string }>("terminal.read", {
      terminal: s.terminalId,
      lines: Math.min(Math.max(lines, 1), 2000),
    });
    const text = r.text ?? [r.history, r.screen].filter(Boolean).join("\n");
    return { text, complete: true };
  }

  async interrupt(id: string, generation?: string, controlId?: string): Promise<void> {
    await this.controlTerminal(this.store.get(id), "terminal.interrupt", generation, controlId);
  }

  async kill(id: string, generation?: string): Promise<void> {
    await this.controlTerminal(this.store.get(id), "terminal.kill", generation);
  }
}
