import type { WorkbenchExecResult } from "../shared/exec.js";
import { runWorkbenchExec } from "./workbench-exec.js";
import { HuhuError, errors, newId } from "@huhu/contracts";
import { Readable } from "node:stream";
import type { Client, ClientChannel, SFTPWrapper } from "ssh2";
import type { WebSessionPrincipal } from "@huhu/kernel";
import * as sftp from "./sftp.js";
import type { DirectoryFollowState, FileOrigin } from "../shared/files.js";
import { openIntegratedShell } from "./shell-directory.js";
import { openPrivilegedSftp } from "./privileged-sftp.js";
import type { z } from "zod";
import type { AuditEntry, SshDeps, Conn, SftpSource, MonitorConnection, ShellInfo, ShellRec } from "./manager-types.js";
import { isQuickHost } from "./manager-types.js";
const SHELL_BUFFER = 64 * 1024;

/** Shell 与 SFTP 共享原连接，始终以会话身份核对所属通道。 */
export abstract class SshChannels {
  private readonly execs = new Map<string, () => boolean>();
  protected readonly conns = new Map<string, Conn>();
  protected readonly shells = new Map<string, ShellRec>();
  protected readonly fileOrigins = new WeakMap<Conn, z.infer<typeof FileOrigin>>();
  protected readonly shellConnections = new WeakMap<ShellRec, Conn>();
  /** 每台 SSH 传输连接同一时间仅运行一个旧入口文件传输。 */
  protected readonly transferring = new Map<string, { controller: AbortController; fileSessionId: string }>();
  constructor(protected readonly d: SshDeps) {}
  protected abstract audit(entry: Omit<AuditEntry, "at">): void;
  /** Run on the current workbench connection and retain one bounded page per stream. */
  async exec(
    hostId: string,
    command: string,
    opts: { timeoutSec?: number; execId?: string; signal?: AbortSignal } = {},
  ): Promise<WorkbenchExecResult> {
    return runWorkbenchExec(this.conns.get(hostId), this.execs, (entry) => this.audit(entry), hostId, command, opts);
  }

  cancel(execId: string): boolean {
    return this.execs.get(execId)?.() ?? false;
  }

  monitorPane(hostId: string, shellId: string): MonitorConnection {
    const shell = this.shells.get(shellId);
    const conn = this.runningShellConnection(hostId, shellId);
    if (!conn || !shell) throw new HuhuError("SSH_DISCONNECTED", "此分栏的原 SSH 连接已关闭");
    return {
      id: this.fileOrigins.get(conn)!.connectionId,
      client: conn.target,
      routeIdentity: conn.routeIdentity,
      release: () => undefined,
      onClose: (closed) => {
        shell.closers.add(closed);
        return () => shell.closers.delete(closed);
      },
    };
  }

  boundTransport(hostId: string, connectionId: string): Client {
    const connection = this.findConnection(hostId, connectionId);
    if (!connection) throw new HuhuError("SSH_DISCONNECTED", "请选择仍然在线的原 SSH 连接");
    return connection.target;
  }

  async openShell(
    hostId: string,
    size: { cols: number; rows: number } = { cols: 80, rows: 24 },
    expected?: Conn,
    onEnd?: () => void,
    integrate = false,
    command?: string,
  ): Promise<ShellInfo> {
    const conn = expected ?? this.conns.get(hostId);
    if (!conn || conn.hostId !== hostId || this.conns.get(conn.slot) !== conn)
      throw new HuhuError("SSH_DISCONNECTED", "该主机的原连接已结束");
    const pty = { term: "xterm-256color", cols: size.cols, rows: size.rows };
    const integrated = integrate ? await openIntegratedShell(conn.target, pty) : undefined;
    const channel =
      integrated?.channel ??
      (await new Promise<ClientChannel>((resolve, reject) => {
        const opened = (error: Error | undefined, stream: ClientChannel) =>
          error ? reject(new HuhuError("SSH_DISCONNECTED", `打开 Shell 失败：${error.message}`)) : resolve(stream);
        if (command) conn.target.exec(command, { pty }, opened);
        else conn.target.shell(pty, opened);
      }));
    if (this.conns.get(conn.slot) !== conn) {
      channel.close();
      throw new HuhuError("SSH_DISCONNECTED", "该主机的原连接已结束");
    }
    const id = `${isQuickHost(hostId) ? "ssh-quick-" : "ssh-"}${newId("cap").replace("cap-", "")}`;
    const rec: ShellRec = {
      id,
      hostId,
      name: `Shell ${this.listShells(hostId).length + 1}`,
      state: "running",
      createdAt: this.d.now().toISOString(),
      channel,
      buffer: [],
      bufferSize: 0,
      viewers: new Set(),
      closers: new Set(),
    };
    this.shells.set(id, rec);
    if (integrated) rec.directory = integrated.directory;
    this.shellConnections.set(rec, conn);
    if (onEnd) rec.closers.add(onEnd);
    channel.on("data", (b: Buffer) => {
      rec.directory?.output(b);
      const recent = b.length > SHELL_BUFFER ? b.subarray(-SHELL_BUFFER) : b;
      if (recent !== b) rec.replayTruncated = true;
      rec.buffer.push(recent);
      rec.bufferSize += recent.length;
      while (rec.bufferSize > SHELL_BUFFER) {
        rec.bufferSize -= rec.buffer.shift()!.length;
        rec.replayTruncated = true;
      }
      for (const v of rec.viewers) v(b);
    });
    channel.on("close", () => {
      this.endShell(rec);
    });
    this.audit({ hostId, action: "shell", result: "ok", detail: id });
    return this.info(rec);
  }

  async openToolShell(
    hostId: string,
    shellId: string,
    connectionId: string,
    command: string,
    signal: AbortSignal,
  ): Promise<ShellInfo> {
    signal.throwIfAborted();
    const parent = this.shells.get(shellId);
    const connection = this.runningShellConnection(hostId, shellId);
    if (!parent || !connection || this.fileOrigins.get(connection)?.connectionId !== connectionId)
      throw new HuhuError("SSH_DISCONNECTED", "服务器工具的原分栏已关闭");
    let childId: string | undefined;
    const closeChild = () => {
      if (childId) this.closeShell(childId);
    };
    const shell = await this.openShell(
      hostId,
      undefined,
      connection,
      () => parent.closers.delete(closeChild),
      false,
      command,
    );
    childId = shell.id;
    if (parent.state !== "running" || signal.aborted) {
      closeChild();
      signal.throwIfAborted();
      throw new HuhuError("SSH_DISCONNECTED", "服务器工具的原分栏已关闭");
    }
    parent.closers.add(closeChild);
    return shell;
  }

  private info(r: ShellRec): ShellInfo {
    return { id: r.id, hostId: r.hostId, name: r.name, state: r.state, createdAt: r.createdAt };
  }
  shellInfo(id: string): ShellInfo | undefined {
    const shell = this.shells.get(id);
    return shell && this.info(shell);
  }
  workbenchShellOwner(id: string): WebSessionPrincipal | undefined {
    const shell = this.shells.get(id);
    if (!shell) return undefined;
    const owner = shell.webOwner;
    if (!owner || owner.signal.aborted || !shell.channel.writable || !this.runningShellConnection(shell.hostId, id))
      return undefined;
    return owner;
  }
  listShells(hostId?: string): ShellInfo[] {
    return [...this.shells.values()]
      .filter((s) => !isQuickHost(s.hostId) && (!hostId || s.hostId === hostId))
      .map((s) => this.info(s));
  }
  closeShell(id: string): boolean {
    const s = this.shells.get(id);
    if (!s) return false;
    this.endShell(s);
    s.channel.close(); // “结束 shell”才关闭 channel；关闭视图不会
    return true;
  }
  /** 绑定一个查看者（WebSocket）：先回放最近输出，再接实时输出。返回 detach 函数；不会关闭 channel。 */
  attachShell(id: string, view: { onData(b: Buffer): void; onEnd(): void; onGap?(): void }, replay = true) {
    const s = this.shells.get(id);
    if (!s) return null;
    if (replay) {
      if (s.replayTruncated) view.onGap?.();
      for (const b of s.buffer) view.onData(b);
    }
    s.viewers.add(view.onData);
    s.closers.add(view.onEnd);
    if (s.state === "ended") queueMicrotask(view.onEnd);
    let paused = false;
    const setOutputPaused = (next: boolean) => {
      if (paused === next || s.state !== "running") return;
      paused = next;
      if (paused) s.channel.pause();
      else s.channel.resume();
    };
    return {
      write: (b: Buffer) => {
        if (s.state === "running") {
          s.directory?.input(b);
          s.channel.write(b);
        }
      },
      resize: (cols: number, rows: number) => {
        if (s.state === "running") s.channel.setWindow(rows, cols, 0, 0);
      },
      setOutputPaused,
      detach: () => {
        s.viewers.delete(view.onData);
        s.closers.delete(view.onEnd);
        setOutputPaused(false);
      },
    };
  }

  protected endShell(shell: ShellRec): void {
    if (shell.state === "ended") return;
    shell.state = "ended";
    for (const notify of shell.closers) notify();
    shell.closers.clear();
  }

  protected finishWorkbenchShell(shell: ShellInfo, signal: AbortSignal, webOwner?: WebSessionPrincipal): ShellInfo {
    if (signal.aborted) {
      this.closeShell(shell.id);
      signal.throwIfAborted();
    }
    if (webOwner) {
      const record = this.shells.get(shell.id);
      if (!record?.channel.writable || !this.runningShellConnection(shell.hostId, shell.id))
        throw new HuhuError("SSH_DISCONNECTED", "该主机的原终端已结束");
      record.webOwner = webOwner;
      // Revocation ends public ownership. The shell itself retains its normal lifetime.
      const revoke = () => {
        delete record.webOwner;
        webOwner.signal.removeEventListener("abort", revoke);
        record.closers.delete(revoke);
      };
      webOwner.signal.addEventListener("abort", revoke, { once: true });
      record.closers.add(revoke);
    }
    return shell;
  }

  protected findConnection(hostId: string, connectionId: string): Conn | undefined {
    return [...this.conns.values()].find(
      (conn) => conn.hostId === hostId && this.fileOrigins.get(conn)?.connectionId === connectionId,
    );
  }

  hasFileConnection(hostId: string, connectionId: string): boolean {
    return this.findConnection(hostId, connectionId) !== undefined;
  }

  private runningShellConnection(hostId: string, shellId: string): Conn | undefined {
    const shell = this.shells.get(shellId);
    const conn = shell && this.shellConnections.get(shell);
    return shell?.state === "running" && conn?.hostId === hostId && this.conns.get(conn.slot) === conn
      ? conn
      : undefined;
  }

  fileOrigin(hostId: string, shellId?: string): z.infer<typeof FileOrigin> | undefined {
    const conn = shellId ? this.runningShellConnection(hostId, shellId) : this.conns.get(hostId);
    return conn && this.fileOrigins.get(conn);
  }

  directoryState(origin: z.infer<typeof FileOrigin> & { shellId?: string | undefined }): DirectoryFollowState {
    if (!origin.shellId) return { state: "unsupported", revision: 0 };
    if (this.fileOrigin(origin.hostId, origin.shellId)?.connectionId !== origin.connectionId)
      return { state: "ended", revision: 0 };
    return this.shells.get(origin.shellId)?.directory?.state() ?? { state: "unsupported", revision: 0 };
  }

  followDirectory(
    origin: z.infer<typeof FileOrigin> & { shellId?: string | undefined },
    revision: number,
    directory: string,
  ): boolean {
    if (!origin.shellId || this.fileOrigin(origin.hostId, origin.shellId)?.connectionId !== origin.connectionId)
      return false;
    const shell = this.shells.get(origin.shellId);
    if (!shell || shell.viewers.size !== 1 || shell.channel.destroyed || !shell.channel.writable) return false;
    const command = shell.directory?.command(revision, directory);
    if (!command) return false;
    shell.channel.write(command);
    return true;
  }

  /** SFTP：每次操作借用绑定的 SSH 连接，独立开关通道。 */
  async withSftp<T>(
    binding: SftpSource,
    action: string,
    detail: string,
    fn: (s: SFTPWrapper, signal: AbortSignal) => Promise<T>,
    opts: { transfer?: boolean; signal?: AbortSignal; timeoutMs?: number; elevated?: boolean } = {},
  ): Promise<T> {
    const { hostId, connectionId, fileSessionId, externalClient: external } = binding;
    const target = external ?? this.findConnection(hostId, connectionId)?.target;
    if (!target) throw new HuhuError("SSH_DISCONNECTED", "文件会话的原连接已断开");
    if (opts.transfer && this.transferring.has(connectionId))
      throw errors.invalidInput("这台主机正在传输另一个文件，请等它完成后再试");
    const ac = new AbortController();
    const privileged = opts.elevated ? binding.privileged : undefined;
    const signal = AbortSignal.any([
      ac.signal,
      binding.signal,
      ...(opts.signal ? [opts.signal] : []),
      ...(privileged ? [privileged.lifetime.signal] : []),
    ]);
    signal.throwIfAborted();
    if (opts.transfer) this.transferring.set(connectionId, { controller: ac, fileSessionId });
    let session: SFTPWrapper | undefined;
    let unlock: (() => void) | undefined;
    let detach = (): void => undefined;
    try {
      // 取消（用户或调度器）与超时都要能让一切立刻结束并释放互斥：连接还活着但服务器不回应时，ssh2 不会自己报错
      const stop = new Promise<never>((_, reject) => {
        const onAbort = () => reject(new HuhuError("INTERNAL", "传输已取消", { retryable: false }));
        if (signal.aborted) onAbort();
        else signal.addEventListener("abort", onAbort, { once: true });
        const timer = opts.transfer
          ? null
          : setTimeout(() => {
              ac.abort();
              reject(new HuhuError("SSH_TIMEOUT", "远端没有响应（60 秒）"));
            }, opts.timeoutMs ?? 60_000);
        const prev = detach;
        detach = () => {
          prev();
          signal.removeEventListener("abort", onAbort);
          if (timer) clearTimeout(timer);
        };
      });
      stop.catch(() => undefined);
      session = await Promise.race([
        privileged
          ? (() => {
              const previous = privileged.tail;
              const held = new Promise<void>((release) => {
                unlock = release;
              });
              privileged.tail = previous.then(() => held);
              return previous.then(() => {
                signal.throwIfAborted();
                return privileged.channel;
              });
            })()
          : opts.elevated
            ? openPrivilegedSftp(target, signal)
            : new Promise<SFTPWrapper>((resolve, reject) =>
                target.sftp((err, channel) => {
                  if (err) return reject(err);
                  if (signal.aborted) {
                    channel.end();
                    return reject(signal.reason);
                  }
                  resolve(channel);
                }),
              ),
        stop,
      ]);
      const live = session;
      // 连接或 SFTP 通道中途关闭时，ssh2 的流不一定报错，操作会一直挂着：这里主动中止并报告断线
      const dead = new Promise<never>((_, reject) => {
        const onClose = () => {
          reject(new HuhuError("SSH_DISCONNECTED", "连接已中断"));
          ac.abort();
        }; // 先报断线，再中止流（否则会先被当成“已取消”）
        target.once("close", onClose);
        live.once("close", onClose);
        const prev = detach;
        detach = () => {
          prev();
          target.removeListener("close", onClose);
          live.removeListener("close", onClose);
        };
      });
      dead.catch(() => undefined);
      const r = await Promise.race([fn(live, signal), dead, stop]);
      if (!external) this.audit({ hostId, action: `sftp.${action}`, result: "ok", detail: detail.slice(0, 500) });
      return r;
    } catch (e) {
      const he = sftp.mapSftpError(e, detail);
      if (!external)
        this.audit({
          hostId,
          action: `sftp.${action}`,
          result: /已取消/.test(he.message) ? "cancelled" : "failed",
          detail: `${detail.slice(0, 400)}：${he.message.slice(0, 100)}`,
        });
      throw he;
    } finally {
      detach();
      try {
        if (!privileged) session?.end();
        if (privileged && session && signal.aborted) privileged.lifetime.abort();
      } catch {
        /* 连接已断 */
      }
      unlock?.();
      if (opts.transfer) this.transferring.delete(connectionId);
    }
  }

  /** 取消原文件会话正在进行的传输。 */
  sftpCancel(source: SftpSource): boolean {
    const transfer = this.transferring.get(source.connectionId);
    if (!transfer || transfer.fileSessionId !== source.fileSessionId) return false;
    transfer.controller.abort();
    return true;
  }

  sftpList(source: SftpSource, dir: string, signal?: AbortSignal) {
    return this.withSftp(source, "list", dir || "~", (s) => sftp.list(s, dir), signal ? { signal } : {});
  }
  sftpRead(source: SftpSource, p: string) {
    return this.withSftp(source, "read", p, (s, sig) => sftp.readText(s, p, sig));
  }
  sftpWrite(source: SftpSource, p: string, text: string, overwrite: boolean) {
    return this.withSftp(source, "write", p, (s, sig) =>
      sftp.writeAtomic(s, p, Readable.from(Buffer.from(text, "utf8")), { overwrite, signal: sig }),
    );
  }
  sftpUpload(source: SftpSource, localPath: string, remotePath: string, overwrite: boolean, signal?: AbortSignal) {
    return this.withSftp(
      source,
      "upload",
      remotePath,
      (s, sig) => sftp.uploadLocal(s, localPath, remotePath, { overwrite, signal: sig }),
      { transfer: true, ...(signal ? { signal } : {}) },
    );
  }
  sftpDownload(source: SftpSource, remotePath: string, localPath: string, overwrite: boolean, signal?: AbortSignal) {
    return this.withSftp(
      source,
      "download",
      remotePath,
      (s, sig) => sftp.downloadToLocal(s, remotePath, localPath, { overwrite, signal: sig }),
      { transfer: true, ...(signal ? { signal } : {}) },
    );
  }
  sftpMkdir(source: SftpSource, p: string) {
    return this.withSftp(source, "mkdir", p, (s) => sftp.mkdir(s, p));
  }
  sftpRename(source: SftpSource, from: string, to: string, overwrite: boolean) {
    return this.withSftp(source, "rename", `${from} → ${to}`, (s) => sftp.rename(s, from, to, overwrite));
  }
  sftpDelete(source: SftpSource, p: string) {
    return this.withSftp(source, "delete", p, (s) => sftp.remove(s, p));
  }
}
