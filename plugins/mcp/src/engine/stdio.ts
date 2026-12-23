import { execFile, spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { join } from "node:path";
import { windowsCommand } from "./windows-command.js";
import { StderrCapture } from "./diagnostics.js";
import type { ProcessExit } from "../shared/source-view.js";
import { setTimeout as delay } from "node:timers/promises";
import { getDefaultEnvironment, type StdioServerParameters } from "@modelcontextprotocol/sdk/client/stdio.js";
import { ReadBuffer, serializeMessage } from "@modelcontextprotocol/sdk/shared/stdio.js";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import type { JSONRPCMessage } from "@modelcontextprotocol/sdk/types.js";

function signalGroup(pid: number, signal: NodeJS.Signals | 0): boolean {
  try {
    process.kill(-pid, signal);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ESRCH") return false;
    throw error;
  }
}

// Never target by image name, process group, or a PID whose owner has exited.
async function stopWindowsTree(child: ChildProcessWithoutNullStreams) {
  const pid = child.pid;
  if (!pid || pid <= 0 || pid === process.pid || child.exitCode !== null || child.signalCode !== null) return;
  const utility = join(process.env["SystemRoot"] ?? "C:\\Windows", "System32", "taskkill.exe");
  await new Promise<void>((resolve) => {
    execFile(utility, ["/PID", String(pid), "/T", "/F"], { windowsHide: true, timeout: 3000 }, (error) => {
      if (error && child.exitCode === null && child.signalCode === null) child.kill();
      resolve();
    });
  });
}

export class GroupStdioTransport implements Transport {
  onclose?: () => void;
  onerror?: (error: Error) => void;
  onmessage?: (message: JSONRPCMessage) => void;
  private readonly messages = new ReadBuffer();
  private child?: ChildProcessWithoutNullStreams;
  private closed?: Promise<void>;
  private readonly stderr = new StderrCapture();
  private reason: Pick<ProcessExit, "code" | "signal" | "error"> = { code: null, signal: null, error: null };
  private failure?: ProcessExit;

  get exit() {
    return this.failure;
  }

  start(): Promise<void> {
    const { command, args = [], cwd, env } = this.parameters;
    const environment = { ...getDefaultEnvironment(), ...env };
    const launch =
      this.platform === "win32"
        ? windowsCommand(command, args, cwd, environment)
        : { command, args, windowsVerbatimArguments: false };
    const child = spawn(launch.command, launch.args, {
      cwd,
      env: environment,
      shell: false,
      windowsVerbatimArguments: launch.windowsVerbatimArguments,
      detached: this.platform !== "win32",
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
    });
    this.child = child;
    child.stderr.on("data", (chunk: Buffer) => {
      if (!this.closed) this.stderr.append(chunk);
    });
    child.stderr.on("error", () => this.fail("STDERR"));
    child.stdin.on("error", () => this.fail("STDIN"));
    child.stdout.on("error", () => this.fail("STDOUT"));
    child.stdout.on("data", (chunk: Buffer) => {
      try {
        this.messages.append(chunk);
        for (let message = this.messages.readMessage(); message; message = this.messages.readMessage()) {
          this.onmessage?.(message);
        }
      } catch {
        this.fail("INVALID_OUTPUT");
      }
    });
    child.once("exit", (code, signal) => {
      if (this.closed) return;
      this.reason = { code, signal, error: null };
      // Drain the last buffered bytes even if a descendant holds a pipe open.
      if (child.stderr.readableEnded) this.beginClose();
      else {
        const timer = setTimeout(() => this.beginClose(), 50);
        child.stderr.once("end", () => {
          clearTimeout(timer);
          this.beginClose();
        });
      }
    });
    return new Promise((resolve, reject) => {
      child.once("spawn", resolve);
      child.on("error", (error: NodeJS.ErrnoException) => {
        this.reason.error = ["ENOENT", "EACCES", "EPERM", "EINVAL"].includes(error.code ?? "") ? error.code! : "SPAWN";
        reject(Object.assign(new Error("MCP stdio process could not start"), { code: this.reason.error }));
        this.beginClose();
      });
    });
  }

  constructor(
    private readonly parameters: StdioServerParameters,
    private readonly platform: NodeJS.Platform = process.platform,
  ) {}

  private fail(code: string) {
    if (this.closed) return;
    this.reason.error = code;
    this.onerror?.(new Error("MCP stdio " + code));
    this.beginClose();
  }

  send(message: JSONRPCMessage): Promise<void> {
    const input = this.child?.stdin;
    if (!input || input.destroyed || this.closed) return Promise.reject(new Error("MCP stdio process is closed"));
    return new Promise((resolve, reject) => {
      input.write(serializeMessage(message), (error) =>
        error ? reject(new Error("MCP stdio send failed")) : resolve(),
      );
    });
  }

  private beginClose(): void {
    void this.close().catch(() => undefined);
  }

  close(): Promise<void> {
    if (this.closed) return this.closed;
    const child = this.child;
    if (this.reason.error || this.reason.signal || this.reason.code !== null || child) {
      this.failure = {
        ...this.reason,
        ...this.stderr.finish(this.parameters, child?.stderr.readableEnded === true || !child?.pid),
      };
    }
    this.closed = Promise.resolve().then(async () => {
      if (!child) return;
      const pid = child.pid;
      try {
        if (this.platform === "win32") {
          if (this.reason.code === null && !this.reason.signal) await stopWindowsTree(child);
          return;
        }
        child.stdin.destroy();
        if (pid === undefined || !signalGroup(pid, "SIGTERM")) return;
        const deadline = Date.now() + 200;
        while (signalGroup(pid, 0)) {
          if (Date.now() >= deadline) {
            signalGroup(pid, "SIGKILL");
            break;
          }
          await delay(20);
        }
      } catch (error) {
        // The SDK closes without awaiting on a failed handshake. Stop signalling an inaccessible group.
        if ((error as NodeJS.ErrnoException).code !== "EPERM") throw error;
        this.onerror?.(Object.assign(new Error("MCP stdio process group cleanup denied"), { code: "EPERM" }));
      } finally {
        if (!child.stdin.destroyed) child.stdin.destroy();
        child.stdout.destroy();
        child.stderr.destroy();
        this.messages.clear();
      }
    });
    this.onclose?.();
    return this.closed;
  }
}
