import { randomUUID } from "node:crypto";
import { accessSync, closeSync, constants, fstatSync, lstatSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import type { RequestListener, Server } from "node:http";
import path from "node:path";
import { errors, HuhuError, PublicHostConfigSchema, type PublicHostConfig } from "@huhu/contracts";
import { endpointRootBinding, type Vault } from "@huhu/vault";
import { z } from "zod";
import { WebListener, type ExplicitWebListenerConfig, type WebListenerStatus } from "./web-listener.js";

const Settings = z.strictObject({ format: z.literal(1), vaultId: z.string().min(1), rootBinding: z.string().min(1), config: PublicHostConfigSchema });
const SETTINGS_FILE = "public-host.json";

type ListenerStatus = WebListenerStatus<ExplicitWebListenerConfig>;
type BindFailure = Extract<ListenerStatus, { state: "error" }>["reason"];
type HostFailure = BindFailure | "read-only" | "vault-mismatch" | "settings-unavailable" | "settings-invalid" | "assets-unavailable" | "close-failed";
type StopReason = "not-configured" | "disabled" | "closed";
type InactiveHost = { state: "stopped"; reason: StopReason } | { state: "starting" | "closing" } | { state: "error"; reason: HostFailure; message: string };
type ActiveHost = Pick<Extract<ListenerStatus, { state: "running" }>, "state" | "generation" | "port" | "addresses"> & { bind: string; publicOrigin?: string };

export type PublicHostStatus = { requested: PublicHostConfig | null } & (InactiveHost | ActiveHost);
export type PublicHostStartMode = "required" | "optional";

export interface PublicHostOptions {
  assetRoot?: string;
  handler: RequestListener;
  /** Called after binding. Return a synchronous disposer for this generation's streams and sessions. */
  onBound?: (server: Server, generation: string, config: Readonly<PublicHostConfig>) => () => void;
}

const messages: Record<HostFailure | StopReason, string> = {
  "not-configured": "公开 Host 尚未配置",
  disabled: "公开 Host 已停用",
  closed: "公开 Host 已关闭",
  "read-only": "只读 Vault 不能启动公开 Host",
  "vault-mismatch": "公开 Host 配置不属于当前 Vault 或物理目录，请重新配置",
  "settings-unavailable": "无法安全读取或写入本机公开 Host 配置",
  "settings-invalid": "本机公开 Host 配置格式无效",
  "assets-unavailable": "Web 工作台构建资源不可用",
  "port-in-use": "公开 Host 端口已被占用",
  "address-unavailable": "公开 Host 无法绑定所选 IP 地址",
  "permission-denied": "没有权限监听公开 Host 地址或端口",
  "browser-blocked-port": "浏览器无法访问该公开 Host 端口",
  "bind-failed": "公开 Host 监听启动失败",
  "close-failed": "公开 Host 连接清退失败",
};

class SettingsProblem extends HuhuError {
  constructor(readonly reason: "vault-mismatch" | "settings-invalid" | "settings-unavailable") {
    super(reason === "settings-unavailable" ? "INTERNAL" : "INVALID_INPUT", messages[reason], { details: { reason } });
  }
}

function hostError(reason: HostFailure): Extract<InactiveHost, { state: "error" }> {
  return { state: "error", reason, message: messages[reason] };
}

function normalizeConfig(config: PublicHostConfig): PublicHostConfig {
  return config.publicOrigin ? { ...config, publicOrigin: new URL(config.publicOrigin).origin } : config;
}

function configuredHost(input: PublicHostConfig): PublicHostConfig {
  const result = PublicHostConfigSchema.safeParse(input);
  if (!result.success) throw errors.invalidInput("公开 Host 配置无效", result.error.issues);
  return normalizeConfig(result.data);
}

const sameConfig = (a: PublicHostConfig, b: PublicHostConfig) => a.enabled === b.enabled && a.bind === b.bind && a.port === b.port && a.publicOrigin === b.publicOrigin;

/** The owning Engine supplies its already-open Vault and keeps the Vault writer lock until close() finishes. */
export class PublicHostConfigService {
  private readonly vaultId: string;
  private readonly rootBinding: string;
  private requested: PublicHostConfig | null = null;
  private inactive: InactiveHost = { state: "stopped", reason: "not-configured" };
  private binding: { listener: WebListener<ExplicitWebListenerConfig>; config: PublicHostConfig } | undefined;
  private pending: Promise<unknown> = Promise.resolve();
  private closing: Promise<PublicHostStatus> | undefined;

  constructor(
    private readonly vault: Vault,
    private readonly options: PublicHostOptions,
  ) {
    this.vaultId = vault.id;
    this.rootBinding = endpointRootBinding(vault.root);
  }

  status(): PublicHostStatus {
    const requested = this.requested && { ...this.requested };
    const binding = this.binding;
    if (binding) {
      const state = binding.listener.status();
      if (state.state === "running") {
        const { bind, publicOrigin } = binding.config;
        return { requested, state: "running", bind, port: state.port, addresses: state.addresses, generation: state.generation, ...(publicOrigin && { publicOrigin }) };
      }
    }
    return { requested, ...this.inactive };
  }

  async start(mode: PublicHostStartMode, override?: PublicHostConfig): Promise<PublicHostStatus> {
    if (this.closing) throw errors.engineClosing();
    const config = override === undefined ? undefined : configuredHost(override);
    return this.enqueue(async () => {
      if (this.vault.readOnly) {
        try {
          this.requested = this.read();
        } catch {
          this.requested = null;
        }
        await this.transition(hostError("read-only"));
      } else {
        try {
          if (config) this.save(config);
          this.requested = config ?? this.read();
        } catch (error) {
          this.requested = null;
          await this.transition(hostError(error instanceof SettingsProblem ? error.reason : "settings-unavailable"));
          return this.startResult(mode);
        }
        await this.apply();
      }
      return this.startResult(mode);
    });
  }

  async configure(input: PublicHostConfig): Promise<PublicHostStatus> {
    if (this.closing) throw errors.engineClosing();
    const config = configuredHost(input);
    return this.enqueue(async () => {
      this.vault.assertWritable();
      try {
        this.save(config);
      } catch (error) {
        if (error instanceof SettingsProblem && error.reason === "vault-mismatch") {
          this.requested = null;
          await this.transition(hostError("vault-mismatch"));
        }
        throw error;
      }
      this.requested = config;
      await this.apply();
      return this.status();
    });
  }

  close(): Promise<PublicHostStatus> {
    return (this.closing ??= this.enqueue(async () => {
      await this.transition({ state: "closing" });
      if (this.inactive.state === "closing") this.inactive = { state: "stopped", reason: "closed" };
      return this.status();
    }));
  }

  private startResult(mode: PublicHostStartMode): PublicHostStatus {
    const status = this.status();
    if (mode === "required" && status.state !== "running") {
      const reason = "reason" in status ? status.reason : "bind-failed";
      const code = reason === "read-only" ? "READ_ONLY_VAULT" : status.state === "stopped" ? "INVALID_INPUT" : "INTERNAL";
      throw new HuhuError(code, messages[reason], { details: { reason } });
    }
    return status;
  }

  private async apply() {
    const config = this.requested;
    if (!config?.enabled) {
      await this.transition({ state: "stopped", reason: config ? "disabled" : "not-configured" });
      return;
    }
    try {
      accessSync(this.runtimeDirectory(), constants.W_OK | constants.X_OK);
    } catch {
      await this.transition(hostError("settings-unavailable"));
      return;
    }
    if (!this.assetsAvailable()) {
      await this.transition(hostError("assets-unavailable"));
      return;
    }
    if (this.binding && sameConfig(this.binding.config, config)) return;

    await this.transition({ state: "starting" });
    if (this.inactive.state === "error") return;

    const { handler, onBound } = this.options;
    const listener = new WebListener<ExplicitWebListenerConfig>(handler, undefined, onBound && ((server, generation) => onBound(server, generation, { ...config })));
    const state = await listener.start({ mode: "explicit", bind: config.bind, port: config.port });
    if (state.state === "running") this.binding = { listener, config };
    else this.inactive = hostError(state.state === "error" ? state.reason : "bind-failed");
  }

  private assetsAvailable(): boolean {
    if (!this.options.assetRoot) return false;
    try {
      const index = path.join(this.options.assetRoot, "index.html");
      if (!statSync(index, { throwIfNoEntry: false })?.isFile()) return false;
      accessSync(index, constants.R_OK);
      return true;
    } catch {
      return false;
    }
  }

  private async transition(state: InactiveHost) {
    const binding = this.binding;
    this.binding = undefined;
    this.inactive = state;
    try {
      await binding?.listener.stop();
    } catch {
      this.inactive = hostError("close-failed");
    }
  }

  private assertVaultBinding(): void {
    try {
      if (this.vault.id === this.vaultId && endpointRootBinding(this.vault.root) === this.rootBinding) return;
    } catch {
      // A disappeared or replaced root cannot authorize this instance to start or write.
    }
    throw new SettingsProblem("vault-mismatch");
  }

  private runtimeDirectory(): string {
    const directory = this.vault.files.abs(path.relative(this.vault.root, this.vault.runtimeDir));
    const entry = lstatSync(directory, { throwIfNoEntry: false });
    const uid = process.getuid?.();
    if (entry && (!entry.isDirectory() || (uid !== undefined && (entry.uid !== uid || (entry.mode & 0o022) !== 0)))) throw new SettingsProblem("settings-unavailable");
    return directory;
  }

  private read(): PublicHostConfig | null {
    this.assertVaultBinding();
    const file = path.join(this.runtimeDirectory(), SETTINGS_FILE);
    const entry = lstatSync(file, { throwIfNoEntry: false });
    if (!entry) return null;
    if (!entry.isFile()) throw new SettingsProblem("settings-unavailable");
    const fd = openSync(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
    let raw: string;
    try {
      const opened = fstatSync(fd);
      const uid = process.getuid?.();
      if (!opened.isFile() || (uid !== undefined && (opened.uid !== uid || (opened.mode & 0o077) !== 0))) throw new SettingsProblem("settings-unavailable");
      raw = readFileSync(fd, "utf8");
    } finally {
      closeSync(fd);
    }
    let saved: z.infer<typeof Settings>;
    try {
      saved = Settings.parse(JSON.parse(raw));
    } catch {
      throw new SettingsProblem("settings-invalid");
    }
    if (saved.vaultId !== this.vaultId || saved.rootBinding !== this.rootBinding) throw new SettingsProblem("vault-mismatch");
    return normalizeConfig(saved.config);
  }

  private save(config: PublicHostConfig): void {
    this.assertVaultBinding();
    try {
      const directory = this.runtimeDirectory();
      mkdirSync(directory, { recursive: true, mode: 0o700 });
      const file = path.join(directory, SETTINGS_FILE);
      const entry = lstatSync(file, { throwIfNoEntry: false });
      if (entry && !entry.isFile()) throw new SettingsProblem("settings-unavailable");
      const saved = { format: 1, vaultId: this.vaultId, rootBinding: this.rootBinding, config };
      const temporary = `${file}.${randomUUID()}.tmp`;
      try {
        writeFileSync(temporary, JSON.stringify(saved) + "\n", { flag: "wx", mode: 0o600, flush: true });
        renameSync(temporary, file);
      } finally {
        rmSync(temporary, { force: true });
      }
    } catch {
      throw new SettingsProblem("settings-unavailable");
    }
  }

  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const next = this.pending.then(operation);
    this.pending = next.catch(() => undefined);
    return next;
  }
}
