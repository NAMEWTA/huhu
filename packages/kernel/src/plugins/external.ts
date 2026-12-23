import { spawn, type ChildProcess } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import {
  AUTOMATIONS_HOST_SERVICE,
  AutomationActionReceiptSchema,
  AutomationInspectResultSchema,
  AutomationPreflightResultSchema,
  errors,
  HuhuError,
  PluginManifestSchema,
  type AutomationObjectRef,
  type AutomationRegistration,
  type CapabilityResult,
  type PlanParams,
  type PluginManifest,
  type PluginStatus,
} from "@huhu/contracts";
import { HUHU_DIR, resolveInVault } from "@huhu/vault";
import { unzipSync } from "fflate";
import type { HuhuApi } from "../context.js";
import type { PluginAdmission, PluginEntry, PluginManager } from "../plugin-manager.js";
import { BUILTIN_ONLY_PERMISSIONS, PERMISSION_TABLE } from "../permissions.js";
import { bindCapability, type CapabilityContext, type CapabilityRegistry } from "../capabilities/define.js";
import type { Dispatcher } from "../dispatcher.js";
import type { PluginPreferences } from "../plugin-preferences.js";
import { externalCommandDescriptors, type ExternalCommandDescriptor } from "./command-descriptors.js";
import { PLUGIN_HOST_SCRIPT } from "./host-script.js";

const MAX_FILES = 300;
const MAX_BYTES = 8 * 1024 * 1024;
const READY_TIMEOUT_MS = 15_000;
const RUN_TIMEOUT_MS = 60_000;

interface Record_ {
  version: string;
  grants?: string[];
}
export interface ExternalInfo {
  manifest: PluginManifest;
  main: string;
  contentDigest: string;
  publisher?: string;
  tags: string[];
  /** 来源目录（folder）或解压后的临时目录（zip）；安装后不再使用。 */
  dir: string;
  cleanup?: () => void;
}
export interface PermissionInfo {
  name: string;
  capabilities: readonly string[];
}
export interface ExternalCommand {
  pluginId: string;
  id: string;
  title: string;
}

export interface ExternalDeps {
  /** Vault 根目录。 */
  root: string;
  plugins: PluginManager;
  preferences: Pick<PluginPreferences, "selection" | "update">;
  registry: CapabilityRegistry;
  dispatcher(): Dispatcher;
  vaultInstance: string;
  /** 运行宿主进程的可执行文件（Electron 主程序，配合 ELECTRON_RUN_AS_NODE）。 */
  nodeBin?: string;
  /** 随应用提供的示例扩展目录。 */
  examplesDir?: string;
  /** 只读 Vault 不能修改或运行外部扩展。 */
  readOnly: boolean;
  assertWritable(): void;
}

/** 宿主进程只拿到运行 Node 所需的最小环境：不把 Engine 进程里的 API 密钥等环境变量带给扩展。 */
function hostEnv(): NodeJS.ProcessEnv {
  const keep = [
    "PATH",
    "HOME",
    "USERPROFILE",
    "TMPDIR",
    "TEMP",
    "TMP",
    "SystemRoot",
    "LANG",
    "LC_ALL",
    "APPDATA",
    "LOCALAPPDATA",
  ];
  const env: NodeJS.ProcessEnv = { ELECTRON_RUN_AS_NODE: "1" };
  for (const k of keep) if (process.env[k] !== undefined) env[k] = process.env[k];
  return env;
}

const reject = (msg: string): never => {
  throw errors.invalidInput(`扩展无效：${msg}`);
};

function walk(dir: string, out: string[] = []): string[] {
  if (!lstatSync(dir).isDirectory()) reject("包路径不是普通目录");
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isSymbolicLink()) reject(`不允许符号链接：${e.name}`);
    if (e.isDirectory()) walk(p, out);
    else if (e.isFile()) out.push(p);
    else reject(`不支持的文件：${e.name}`);
  }
  return out;
}

type Failure = Extract<CapabilityResult<unknown>, { ok: false }>;
type Delegation = {
  context: CapabilityContext;
  command: ExternalCommandDescriptor;
  vaultInstance: string;
  expires: number;
  controller: AbortController;
  childFailures: Map<string, Failure>;
  inflight: number;
  uncertain?: Failure;
  settle(result: CapabilityResult<unknown>): void;
};

type Host = {
  child: ChildProcess;
  snapshot: string;
  commands: Map<string, ExternalCommandDescriptor>;
  pending: Map<string, Delegation>;
  lifetime: AbortController;
  closed: Promise<void>;
  stop?: Promise<void>;
};

const failure = (error: HuhuError): Failure => ({ ok: false, error: error.toJSON() });
const rethrow = ({ code, message, retryable, details, recovery }: Failure["error"]): never => {
  throw new HuhuError(code, message, { retryable, ...(details && { details }), ...(recovery && { recovery }) });
};

type BoundAutomationCommand = ReturnType<Dispatcher["bindAutomationCommand"]>;
type AutomationRetryRequest = {
  pluginId: string;
  actionId: string;
  commandRevision: string;
  occurrence: { operationRef: string };
  input: { target: AutomationObjectRef; params: PlanParams };
  signal: AbortSignal;
};

/** External Node hosts get one capability delegation per active, declared command. */
export class ExternalPlugins {
  private readonly hosts = new Map<string, Host>();
  private readonly descriptors = new WeakMap<PluginManifest, ExternalCommandDescriptor[]>();
  private readonly boundActions = new Map<string, BoundAutomationCommand>();
  private readonly refreshAutomation = new Map<string, () => Promise<void>>();
  private readonly installed = new Map<string, { info: ExternalInfo; digest: string }>();
  private mutations: Promise<unknown> = Promise.resolve();
  private builtinIds = new Set(["kernel"]);

  constructor(private readonly d: ExternalDeps) {}

  private get recordFile(): string {
    return `${HUHU_DIR}/plugins/external.json`;
  }
  private get trustFile(): string {
    return `${HUHU_DIR}/local/external-trust.json`;
  }
  private get ownerFile(): string {
    return `${HUHU_DIR}/plugins/external-owners.json`;
  }
  private pkgDir(id: string, version: string): string {
    return resolveInVault(this.d.root, `${HUHU_DIR}/plugins/external/${id}/${version}`);
  }
  dataDir(id: string): string {
    return resolveInVault(this.d.root, `${HUHU_DIR}/plugins/data/${id}`);
  }
  private readJson<T>(file: string, fallback: T): T {
    try {
      const absolute = resolveInVault(this.d.root, file);
      return existsSync(absolute) ? (JSON.parse(readFileSync(absolute, "utf8")) as T) : fallback;
    } catch {
      return fallback;
    }
  }
  private records(): Record<string, Record_> {
    const records = this.readJson<Record<string, Record_>>(this.recordFile, {});
    return Object.fromEntries(
      Object.entries(records ?? {}).flatMap(([id, record]) => {
        if (
          !PluginManifestSchema.shape.id.safeParse(id).success ||
          !PluginManifestSchema.shape.version.safeParse(record?.version).success
        )
          return [];
        return [[id, { version: record.version, ...(record.grants && { grants: record.grants }) }]];
      }),
    );
  }
  private writeJson(file: string, value: unknown): void {
    this.writeIndex(file, Buffer.from(`${JSON.stringify(value, null, 2)}\n`));
  }
  private writeIndex(file: string, bytes: Buffer): void {
    mkdirSync(path.dirname(file), { recursive: true });
    const stage = `${file}.${randomBytes(8).toString("hex")}.tmp`;
    try {
      writeFileSync(stage, bytes, { flag: "wx", mode: 0o600 });
      renameSync(stage, file);
    } finally {
      rmSync(stage, { force: true });
    }
  }
  private changeIndex(relative: string, id: string, value?: unknown): () => void {
    const file = resolveInVault(this.d.root, relative);
    const prior = lstatSync(file, { throwIfNoEntry: false });
    if (prior && !prior.isFile()) reject("扩展索引不是普通文件");
    const original = prior && readFileSync(file);
    const parse = (bytes: Buffer | undefined): Record<string, unknown> => {
      if (!bytes) return {};
      try {
        const decoded: unknown = JSON.parse(bytes.toString("utf8"));
        if (decoded && typeof decoded === "object" && !Array.isArray(decoded))
          return decoded as Record<string, unknown>;
      } catch {
        // 保留原始索引，避免不可读的索引被单项写入覆盖。
      }
      return reject("扩展索引格式无效");
    };
    const current = parse(original);
    const next = { ...current };
    if (value === undefined) {
      if (!Object.hasOwn(next, id)) return () => {};
      delete next[id];
    } else next[id] = value;
    const written = Buffer.from(`${JSON.stringify(next, null, 2)}\n`);
    this.writeIndex(file, written);
    return () => {
      if (existsSync(file) && readFileSync(file).equals(written)) {
        if (original) this.writeIndex(file, original);
        else rmSync(file);
        return;
      }
      const latest = parse(existsSync(file) ? readFileSync(file) : undefined);
      if (!isDeepStrictEqual(latest[id], value)) throw errors.versionConflict("");
      if (Object.hasOwn(current, id)) latest[id] = current[id];
      else delete latest[id];
      this.writeJson(file, latest);
    };
  }
  private mutate<T>(task: () => Promise<T> | T): Promise<T> {
    const change = this.mutations.then(() => {
      this.d.assertWritable();
      return task();
    });
    this.mutations = change.catch(() => undefined);
    return change;
  }
  private trusted(): Record<string, string> {
    return this.readJson<Record<string, string> | null>(this.trustFile, null) ?? {};
  }

  has(id: string): boolean {
    return Object.hasOwn(this.records(), id);
  }
  /** 信任和可写性只决定扩展能否运行。用户选择由 Vault 偏好负责。 */
  admission(id: string): PluginAdmission | null {
    if (this.d.readOnly) return "read-only";
    const all = this.records();
    const r = Object.hasOwn(all, id) ? all[id] : undefined;
    const trusted = this.trusted();
    if (!r || !Object.hasOwn(trusted, id)) return "untrusted";
    const key = this.contentDigest(id);
    return key && trusted[id] === key ? null : "hash-mismatch";
  }

  contentDigest(id: string): string | undefined {
    const records = this.records();
    const record = Object.hasOwn(records, id) ? records[id] : undefined;
    if (!record) return;
    try {
      return this.packageDigest(this.pkgDir(id, record.version), record.version);
    } catch {
      return;
    }
  }

  trust(id: string, expectedDigest: string): Promise<void> {
    return this.mutate(async () => {
      const current = this.installed.get(id);
      const digest = this.contentDigest(id);
      if (!current || !digest || digest !== expectedDigest) throw errors.versionConflict(digest ?? "");
      const info = this.inspect(current.info.dir);
      if (!isDeepStrictEqual(current.info.manifest, info.manifest) || current.info.main !== info.main) {
        reject("扩展清单或入口已变化，请重新安装并确认权限");
      }
      const grants = this.records()[id]?.grants;
      if (
        !Array.isArray(grants) ||
        new Set(grants).size !== grants.length ||
        grants.some((grant) => !info.manifest.permissions.includes(grant))
      ) {
        reject("已保存的扩展权限与清单不符");
      }
      if (current.digest !== digest) {
        await this.d.plugins.unregister(id);
        this.register(info, digest);
      }
      const latest = this.contentDigest(id);
      if (latest !== digest) throw errors.versionConflict(latest ?? "");
      this.changeIndex(this.trustFile, id, digest);
    });
  }
  /** 信任绑定版本 + 包内容哈希：同版本的文件被替换后不再自动运行。 */
  private packageDigest(dir: string, version: string): string {
    const h = createHash("sha256");
    for (const f of walk(dir).sort()) h.update(path.relative(dir, f)).update("\0").update(readFileSync(f)).update("\0");
    return `${version}:${h.digest("hex")}`;
  }
  permissionInfo(manifest: PluginManifest): PermissionInfo[] {
    return manifest.permissions.map((name) => ({ name, capabilities: PERMISSION_TABLE[name] ?? [] }));
  }

  grantsOf(id: string): readonly string[] {
    const all = this.records();
    if (!Object.hasOwn(all, id)) return [];
    const declared = this.d.plugins.permissionsOf(id);
    const granted = all[id]?.grants;
    return Array.isArray(granted) ? granted.filter((name) => declared.includes(name)) : [];
  }

  setGrants(id: string, grants: string[]): Promise<void> {
    return this.mutate(async () => {
      const all = this.records();
      if (!Object.hasOwn(all, id) || !this.installed.has(id)) throw errors.notFound("扩展授权");
      const declared = this.d.plugins.permissionsOf(id);
      if (new Set(grants).size !== grants.length || grants.some((name) => !declared.includes(name)))
        throw errors.invalidInput("授权超出扩展清单");
      const previous = all[id]!.grants ?? [];
      if (previous.length === grants.length && grants.every((grant) => previous.includes(grant))) return;
      this.changeIndex(this.recordFile, id, { version: all[id]!.version, grants });
      await this.refreshAutomation.get(id)?.();
    });
  }

  declare(manifest: PluginManifest, pendingInstall: boolean): void {
    const { id, version } = manifest;
    const digest = this.installed.get(id)?.digest ?? this.packageDigest(this.pkgDir(id, version), version);
    const commands = externalCommandDescriptors(manifest, digest);
    this.d.registry.declareDescriptors(
      manifest.id,
      commands.map(({ capability }) => capability),
      manifest.contributes.capabilities,
      pendingInstall,
    );
    this.descriptors.set(manifest, commands);
  }

  /** 读取并校验清单；zip 先安全解压到临时目录。 */
  inspect(source: string): ExternalInfo {
    if (!path.isAbsolute(source) || !existsSync(source)) throw errors.invalidInput("来源不存在");
    let dir = source;
    let cleanup: (() => void) | undefined;
    if (statSync(source).isFile()) {
      if (!/\.zip$/i.test(source)) reject("请选择文件夹或 .zip");
      const tmp = mkdtempSync(path.join(tmpdir(), "huhu-ext-"));
      cleanup = () => rmSync(tmp, { recursive: true, force: true });
      try {
        this.unzipTo(source, tmp);
      } catch (e) {
        cleanup();
        throw e;
      }
      const entries = readdirSync(tmp);
      dir =
        entries.length === 1 &&
        statSync(path.join(tmp, entries[0] as string)).isDirectory() &&
        !existsSync(path.join(tmp, "huhu-plugin.json"))
          ? path.join(tmp, entries[0] as string)
          : tmp;
    }
    try {
      const files = walk(dir);
      if (files.length > MAX_FILES) reject(`文件过多（最多 ${MAX_FILES} 个）`);
      if (files.reduce((n, f) => n + statSync(f).size, 0) > MAX_BYTES) reject("体积过大（最多 8 MB）");
      const manifestFile = path.join(dir, "huhu-plugin.json");
      if (!existsSync(manifestFile)) reject("缺少 huhu-plugin.json");
      let raw: Record<string, unknown>;
      try {
        raw = JSON.parse(readFileSync(manifestFile, "utf8")) as Record<string, unknown>;
      } catch {
        return reject("huhu-plugin.json 不是合法 JSON");
      }
      const parsed = PluginManifestSchema.safeParse(raw);
      if (!parsed.success)
        return reject(parsed.error.issues.map((i) => `${i.path.join(".")}：${i.message}`).join("；"));
      const manifest = parsed.data;
      if (manifest.origin !== "external") reject("origin 必须是 external");
      externalCommandDescriptors(manifest, manifest.version);
      if (this.builtinIds.has(manifest.id) || (this.d.plugins.has(manifest.id) && !this.has(manifest.id)))
        reject(`id 与内置插件冲突：${manifest.id}`);
      const bad = manifest.permissions.filter(
        (p) => !Object.hasOwn(PERMISSION_TABLE, p) || BUILTIN_ONLY_PERMISSIONS.has(p),
      );
      if (bad.length > 0) reject(`未知权限：${bad.join("、")}`);
      if (new Set(manifest.permissions).size !== manifest.permissions.length) reject("权限声明重复");
      const main = typeof raw["main"] === "string" ? (raw["main"] as string) : "main.mjs";
      const abs = path.resolve(dir, main);
      if (path.isAbsolute(main) || !abs.startsWith(path.resolve(dir) + path.sep) || !/\.(mjs|js)$/.test(main))
        reject("main 必须是包内的 .mjs / .js 文件");
      if (!existsSync(abs) || lstatSync(abs).isSymbolicLink()) reject(`main 文件不存在：${main}`);
      return {
        manifest,
        main,
        contentDigest: this.packageDigest(dir, manifest.version),
        ...(typeof raw["publisher"] === "string" ? { publisher: raw["publisher"] as string } : {}),
        tags: Array.isArray(raw["tags"])
          ? (raw["tags"] as unknown[]).filter((t): t is string => typeof t === "string")
          : [],
        dir,
        ...(cleanup ? { cleanup } : {}),
      };
    } catch (e) {
      cleanup?.();
      throw e;
    }
  }

  private unzipTo(zip: string, target: string): void {
    if (statSync(zip).size > MAX_BYTES) reject("zip 体积过大（最多 8 MB）");
    let entries: Record<string, Uint8Array>;
    try {
      // 在解压之前按声明的原始大小累计：文件数 / 总体积超限就不解压（防压缩炸弹）
      let files = 0;
      let declared = 0;
      entries = unzipSync(readFileSync(zip), {
        filter: (f) => {
          files += 1;
          declared += f.originalSize;
          if (files > MAX_FILES) reject(`文件过多（最多 ${MAX_FILES} 个）`);
          if (f.originalSize > MAX_BYTES || declared > MAX_BYTES) reject("体积过大（最多 8 MB）");
          return true;
        },
      });
    } catch (e) {
      if (e instanceof Error && e.name === "HuhuError") throw e;
      return reject("不是有效的 zip 文件");
    }
    let total = 0;
    const names = Object.keys(entries);
    if (names.length > MAX_FILES) reject(`文件过多（最多 ${MAX_FILES} 个）`);
    for (const name of names) {
      const norm = path.posix.normalize(name.replace(/\\/g, "/"));
      if (norm.startsWith("../") || norm === ".." || path.posix.isAbsolute(norm) || /^[A-Za-z]:/.test(norm))
        reject(`不安全的路径：${name}`);
      if (name.endsWith("/")) continue;
      const bytes = entries[name] as Uint8Array;
      total += bytes.byteLength;
      if (total > MAX_BYTES) reject("体积过大（最多 8 MB）");
      const out = path.join(target, norm);
      mkdirSync(path.dirname(out), { recursive: true });
      writeFileSync(out, bytes);
    }
  }

  /** 随应用提供的示例扩展（发现页）。 */
  examples(): {
    id: string;
    manifest: PluginManifest;
    publisher: string;
    tags: string[];
    installed: boolean;
    source: string;
  }[] {
    const root = this.d.examplesDir;
    if (!root || !existsSync(root)) return [];
    const out = [];
    for (const name of readdirSync(root).sort()) {
      const dir = path.join(root, name);
      try {
        if (!statSync(dir).isDirectory()) continue;
        const info = this.inspect(dir);
        out.push({
          id: info.manifest.id,
          manifest: info.manifest,
          publisher: info.publisher ?? "HUHU 示例",
          tags: info.tags,
          installed: this.d.plugins.status(info.manifest.id) !== undefined,
          source: dir,
        });
      } catch {
        // 损坏的示例不显示
      }
    }
    return out;
  }

  /** 登记已安装的扩展；由 Engine 在私有监听就绪后协调启动。 */
  load(builtinIds: Iterable<string>): void {
    this.builtinIds = new Set(["kernel", ...builtinIds]);
    const records = Object.entries(this.records());
    const savedOwners =
      this.readJson<Record<string, { version: string; names: string[] }> | null>(this.ownerFile, null) ?? {};
    for (const [id, { version }] of records) {
      const entry = Object.hasOwn(savedOwners, id) ? savedOwners[id] : undefined;
      if (
        this.builtinIds.has(id) ||
        entry?.version !== version ||
        !Array.isArray(entry.names) ||
        entry.names.some((name) => typeof name !== "string")
      )
        continue;
      try {
        this.d.registry.reservePluginNames(id, entry.names);
      } catch (error) {
        this.reportInvalid(id, version, error);
      }
    }
    for (const [id, { version }] of records) {
      if (
        this.builtinIds.has(id) ||
        this.d.plugins.has(id) ||
        this.d.plugins.status(id)?.reasonCode === "invalid-manifest"
      )
        continue;
      try {
        const info = this.inspect(this.pkgDir(id, version));
        if (info.manifest.id !== id || info.manifest.version !== version) reject("安装记录与清单的 id 或版本不一致");
        this.register(info, this.packageDigest(info.dir, version));
      } catch (error) {
        this.reportInvalid(id, version, error);
      }
    }
  }

  private reportInvalid(id: string, version: string, error: unknown): void {
    this.d.plugins.reportInvalidManifest({
      id,
      title: id,
      version,
      error: error instanceof Error ? error.message : String(error),
    });
  }

  private register(info: ExternalInfo, digest: string, pendingInstall = false): void {
    const { id } = info.manifest;
    this.installed.set(id, { info, digest });
    try {
      this.d.plugins.register(this.entry(info), pendingInstall);
    } catch (error) {
      this.installed.delete(id);
      throw error;
    }
  }

  automationActionIds(): string[] {
    return [...this.installed.values()].flatMap(({ info: { manifest } }) =>
      (manifest.contributes.automationActions ?? []).map(({ definition }) => definition.actionId),
    );
  }

  async authorizeAutomationRetry(request: AutomationRetryRequest) {
    const { pluginId, actionId, commandRevision, occurrence, input, signal } = request;
    const command = this.boundActions.get(actionId);
    if (!command || command.pluginId !== pluginId || command.revision !== commandRevision) return "blocked" as const;
    return this.d.dispatcher().automationRetry(command, { ...input, operationRef: occurrence.operationRef }, signal);
  }

  private connectAutomation(api: HuhuApi, host: Host, manifest: PluginManifest, packageDigest: string) {
    const declarations = manifest.contributes.automationActions;
    if (!declarations?.length) return;
    return api.useService<AutomationRegistration>(AUTOMATIONS_HOST_SERVICE, (automation, binding) => {
      const dispatcher = this.d.dispatcher();
      const pluginId = manifest.id;
      const assertCurrent = () => {
        binding.assertActive();
        host.lifetime.signal.throwIfAborted();
        if (
          this.hosts.get(pluginId) !== host ||
          this.installed.get(pluginId)?.digest !== packageDigest ||
          this.admission(pluginId)
        )
          throw errors.permissionDenied(pluginId);
      };
      const signal = AbortSignal.any([binding.signal, host.lifetime.signal]);
      for (const declaration of declarations) {
        const { definition } = declaration;
        const bind = (commandId: string, phase: BoundAutomationCommand["phase"]) => {
          const command = host.commands.get(commandId)?.capability;
          if (!command || typeof command.commandInvocation !== "object") throw errors.permissionDenied(commandId);
          return dispatcher.bindAutomationCommand({
            pluginId,
            actionId: definition.actionId,
            vaultInstance: this.d.vaultInstance,
            capability: command.name,
            revision: command.commandInvocation.revision,
            phase,
            signal,
            assertCurrent,
          });
        };
        const execute = bind(declaration.executeCommandId, "execute");
        const preflight = declaration.preflightCommandId && bind(declaration.preflightCommandId, "preflight");
        const inspect = declaration.inspectCommandId && bind(declaration.inspectCommandId, "inspect");
        const call = async (
          command: BoundAutomationCommand,
          input: unknown,
          current: AbortSignal,
          assertAdmissible?: () => void,
        ) => {
          const result = await dispatcher.callAutomationAction(command, input, current, assertAdmissible);
          return result.ok ? result.data : rethrow(result.error);
        };
        automation.registerAction(definition, {
          commandRevision: execute.revision,
          verifyObject: (selector, reference, principal) => {
            assertCurrent();
            return principal.vaultId === binding.consumer.vaultId && selector.kind === reference.kind
              ? "allowed"
              : "not-owned";
          },
          preflight: async (input, context) =>
            preflight
              ? AutomationPreflightResultSchema.parse(await call(preflight, input, context.signal))
              : { kind: "ready", safeSummary: "已核对动作声明，扩展未提供领域预检" },
          execute: async (input, context) => {
            const { operationRef } = context.occurrence;
            const receipt = AutomationActionReceiptSchema.parse(
              await call(execute, { ...input, operationRef }, context.signal, context.assertAdmissible),
            );
            if (receipt.operationRef !== operationRef) throw errors.idempotencyMismatch();
            return receipt;
          },
          ...(inspect && {
            inspect: async (operationRef: string, context: { signal: AbortSignal }) => {
              const result = AutomationInspectResultSchema.parse(await call(inspect, { operationRef }, context.signal));
              return result.kind === "accepted" && result.effect.operationRef !== operationRef
                ? { kind: "unknown" as const, reason: "扩展回执引用不匹配" }
                : result;
            },
          }),
        });
        this.boundActions.set(definition.actionId, execute);
        binding.onDispose(() => {
          if (this.boundActions.get(definition.actionId) === execute) this.boundActions.delete(definition.actionId);
        });
      }
    });
  }

  private entry(info: ExternalInfo): PluginEntry {
    const { manifest, main } = info;
    const dir = this.pkgDir(manifest.id, manifest.version);
    return {
      manifest,
      grantedPermissions: () => this.grantsOf(manifest.id),
      confirmStopped: async () => {
        const host = this.hosts.get(manifest.id);
        if (host) await this.stopHost(manifest.id, host);
      },
      apply: async (ctx, api) => {
        const descriptors = this.descriptors.get(manifest) ?? [];
        const host = await this.spawnHost(manifest.id, dir, main, descriptors);
        ctx.effect(() => () => this.stopHost(manifest.id, host));
        for (const command of descriptors) {
          api.defineCapability(
            bindCapability(command.capability, (context, args) => this.runCommand(host, command, context, args)),
          );
        }
        if (manifest.contributes.automationActions?.length) {
          const digest = this.installed.get(manifest.id)!.digest;
          const connect = () =>
            this.grantsOf(manifest.id).includes("automations.register")
              ? this.connectAutomation(api, host, manifest, digest)
              : undefined;
          let disconnect = connect();
          const refresh = async () => {
            await disconnect?.();
            if (!host.lifetime.signal.aborted) disconnect = connect();
          };
          this.refreshAutomation.set(manifest.id, refresh);
          ctx.effect(() => async () => {
            if (this.refreshAutomation.get(manifest.id) === refresh) this.refreshAutomation.delete(manifest.id);
            await disconnect?.();
          });
        }
      },
    };
  }

  install(source: string, grants: string[], enable: boolean, expectedDigest?: string): Promise<PluginStatus> {
    return this.mutate(async () => {
      const info = this.inspect(source);
      try {
        const { id, version, permissions } = info.manifest;
        const digest = info.contentDigest;
        if (expectedDigest !== undefined && expectedDigest !== digest) throw errors.versionConflict(digest);
        if (!isDeepStrictEqual([...grants].sort(), [...permissions].sort()))
          throw errors.invalidInput("授权与扩展请求的权限不一致，请重新确认");
        if (this.has(id) || this.d.plugins.has(id)) throw errors.nameConflict(`扩展已安装：${id}`);
        const target = this.pkgDir(id, version);
        if (lstatSync(target, { throwIfNoEntry: false })) throw errors.nameConflict(`扩展包目录已存在：${id}`);
        const parent = path.dirname(target);
        const hadParent = existsSync(parent);
        const data = this.dataDir(id);
        const hadData = existsSync(data);
        const rollback: (() => void | Promise<void>)[] = [];
        try {
          mkdirSync(parent, { recursive: true });
          if (!hadParent) rollback.push(() => rmdirSync(parent));
          mkdirSync(target);
          rollback.push(() => rmSync(target, { recursive: true, force: true }));
          cpSync(info.dir, target, { recursive: true, dereference: false });
          const copied = this.inspect(target);
          if (
            copied.contentDigest !== digest ||
            !isDeepStrictEqual(info.manifest, copied.manifest) ||
            info.main !== copied.main
          )
            reject("安装时扩展内容已变化，请重新检查");
          if (!hadData) rollback.push(() => rmSync(data, { recursive: true, force: true }));
          rollback.push(this.changeIndex(this.recordFile, id, { version, grants }));
          rollback.push(this.changeIndex(this.trustFile, id, digest));
          this.register(copied, digest, true);
          let releaseNames: (() => void) | undefined;
          rollback.push(async () => {
            await this.d.plugins.unregister(id);
            this.installed.delete(id);
            releaseNames?.();
          });
          releaseNames = this.d.registry.confirmPluginInstall(id);
          const names = this.d.registry.knownNames().filter((name) => this.d.registry.knownPlugin(name) === id);
          rollback.push(this.changeIndex(this.ownerFile, id, { version, names }));
          if (enable) await this.d.preferences.update(new Map([[id, true]]));
        } catch (error) {
          await this.restore(rollback, error);
        }
        this.d.plugins.completeInstall(id);
        await this.d.plugins.reconcile({ ids: [id] });
        this.d.plugins.selectionChanged([id]);
        return this.d.plugins.status(id)!;
      } finally {
        info.cleanup?.();
      }
    });
  }

  private async restore(rollback: (() => void | Promise<void>)[], error: unknown): Promise<never> {
    const failures: string[] = [];
    for (const undo of rollback.reverse()) {
      try {
        await undo();
      } catch (failure) {
        failures.push(failure instanceof Error ? failure.message : String(failure));
      }
    }
    if (failures.length)
      throw new HuhuError("INTERNAL", "无法确认扩展操作已完整回滚", {
        retryable: false,
        details: { outcome: "unknown", failures },
      });
    throw error;
  }

  /** 卸载：默认保留数据目录（ACC-PL-04）；eraseData 单独选择。 */
  uninstall(id: string, eraseData: boolean): Promise<void> {
    return this.mutate(async () => {
      const records = this.records();
      const record = Object.hasOwn(records, id) ? records[id] : undefined;
      if (!record || this.builtinIds.has(id)) throw errors.notFound(`不是已安装的外部扩展：${id}`);
      const directories = [path.dirname(this.pkgDir(id, record.version)), ...(eraseData ? [this.dataDir(id)] : [])];
      const rollback: (() => void | Promise<void>)[] = [];
      const removed: string[] = [];
      try {
        await this.d.plugins.unregister(id, async () => {
          for (const dir of directories) {
            if (!lstatSync(dir, { throwIfNoEntry: false })) continue;
            const staged = mkdtempSync(`${dir}.removed-`);
            const saved = path.join(staged, "saved");
            removed.push(staged);
            rollback.push(() => rmdirSync(staged));
            renameSync(dir, saved);
            rollback.push(() => renameSync(saved, dir));
          }
          rollback.push(this.changeIndex(this.recordFile, id));
          rollback.push(this.changeIndex(this.trustFile, id));
          rollback.push(this.changeIndex(this.ownerFile, id));
          if (this.d.preferences.selection(id).source === "user")
            await this.d.preferences.update(new Map([[id, null]]));
        });
      } catch (error) {
        try {
          await this.restore(rollback, error);
        } finally {
          if (!this.d.plugins.cleanupError(id) && this.installed.has(id)) await this.d.plugins.reconcile({ ids: [id] });
          this.d.plugins.selectionChanged([id]);
        }
      }
      this.installed.delete(id);
      this.d.plugins.removeInvalidManifest(id);
      this.d.plugins.selectionChanged([id]);
      try {
        for (const dir of removed) rmSync(dir, { recursive: true, force: true });
      } catch {
        throw new HuhuError("INTERNAL", "扩展已注销，无法确认卸载暂存文件已清理", {
          retryable: false,
          details: { outcome: "unknown" },
        });
      }
    });
  }

  commands(): ExternalCommand[] {
    const { plugins, registry } = this.d;
    const available = new Map<string, boolean>();
    return registry.knownNames().flatMap((name) => {
      const descriptor = registry.getDescriptor(name);
      if (!descriptor || typeof descriptor.commandInvocation !== "object") return [];
      const { plugin: pluginId, title } = descriptor;
      const prefix = `extensions.${pluginId}.`;
      if (!name.startsWith(prefix)) return [];
      if (!available.has(pluginId))
        available.set(pluginId, plugins.isEnabled(pluginId) || plugins.isAwaitingActivation(pluginId));
      return available.get(pluginId) ? [{ pluginId, id: name.slice(prefix.length), title }] : [];
    });
  }

  async forwardCommand(context: CapabilityContext, pluginId: string, commandId: string, input: unknown) {
    const result = await this.d.dispatcher().forwardCommand(context, `extensions.${pluginId}.${commandId}`, input);
    if (!result.ok) return rethrow(result.error);
    return { result: result.data, ...(result.opId && { operationId: result.opId }) };
  }

  private async runCommand(
    host: Host,
    command: ExternalCommandDescriptor,
    context: CapabilityContext,
    args: unknown,
  ): Promise<unknown> {
    if (
      host.lifetime.signal.aborted ||
      context.signal.aborted ||
      (context.session && context.session.vaultInstance !== this.d.vaultInstance)
    )
      throw errors.permissionDenied(command.capability.name);
    if (host.pending.size >= 8) throw errors.invalidInput("这个扩展正在执行的命令过多");
    const handle = randomBytes(32).toString("base64url");
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, context.signal, host.lifetime.signal]);
    const expires = Date.now() + RUN_TIMEOUT_MS;
    const timer = setTimeout(() => controller.abort(), RUN_TIMEOUT_MS);
    timer.unref();
    let cancel: (() => void) | undefined;
    try {
      const result = await new Promise<CapabilityResult<unknown>>((settle) => {
        cancel = () =>
          settle(
            failure(new HuhuError("INTERNAL", "命令委托已结束", { retryable: false, details: { outcome: "unknown" } })),
          );
        signal.addEventListener("abort", cancel, { once: true });
        host.pending.set(handle, {
          context,
          command,
          vaultInstance: this.d.vaultInstance,
          expires,
          controller,
          childFailures: new Map(),
          inflight: 0,
          settle,
        });
        host.child.send({ type: "run", handle, id: command.commandId, args }, (error) => {
          if (error) controller.abort();
        });
      });
      if (!result.ok) return rethrow(result.error);
      this.d.dispatcher().assertCommandCurrent(context);
      const output = command.capability.output.safeParse(result.data);
      if (!output.success)
        throw new HuhuError("INTERNAL", "扩展命令输出不符合声明", {
          retryable: false,
          details: { outcome: "unknown" },
        });
      return output.data;
    } finally {
      clearTimeout(timer);
      if (cancel) signal.removeEventListener("abort", cancel);
      host.pending.delete(handle);
      controller.abort();
      if (host.child.connected) host.child.send({ type: "end", handle }, () => undefined);
    }
  }

  private receive(host: Host, m: Record<string, unknown>) {
    const handle = m["handle"];
    if (typeof handle !== "string") return;
    const invocation = host.pending.get(handle);
    if (
      !invocation ||
      this.hosts.get(invocation.command.capability.plugin) !== host ||
      invocation.vaultInstance !== this.d.vaultInstance ||
      invocation.expires <= Date.now() ||
      invocation.context.signal.aborted ||
      invocation.controller.signal.aborted ||
      host.lifetime.signal.aborted
    )
      return;
    if (m["type"] === "child-call") {
      const callId = m["callId"];
      const capability = m["capability"];
      if (typeof callId !== "string" || typeof capability !== "string") return;
      void this.childCall(host, invocation, handle, callId, capability, m["input"], m["step"]);
    } else if (m["type"] === "result") {
      host.pending.delete(handle);
      if (invocation.uncertain) {
        invocation.settle(invocation.uncertain);
      } else if (invocation.inflight !== 0) {
        invocation.settle(
          failure(
            new HuhuError("INTERNAL", "命令结束时仍有子调用", { retryable: false, details: { outcome: "unknown" } }),
          ),
        );
      } else if (m["ok"] === true) {
        invocation.settle({ ok: true, data: m["result"] });
      } else {
        const failedCallId = m["failedCallId"];
        const childFailure = typeof failedCallId === "string" ? invocation.childFailures.get(failedCallId) : undefined;
        invocation.settle(
          childFailure ??
            failure(new HuhuError("INTERNAL", "扩展命令失败", { retryable: false, details: { outcome: "unknown" } })),
        );
      }
    }
  }

  private async childCall(
    host: Host,
    invocation: Delegation,
    handle: string,
    callId: string,
    capability: string,
    input: unknown,
    step: unknown,
  ) {
    const send = (result: CapabilityResult<unknown>) => {
      if (host.pending.get(handle) !== invocation || !host.child.connected) return;
      if (!result.ok) {
        if (result.error.details?.["outcome"] === "unknown") invocation.uncertain = result;
        if (invocation.childFailures.size >= 40)
          invocation.childFailures.delete(invocation.childFailures.keys().next().value!);
        invocation.childFailures.set(callId, result);
      }
      host.child.send({ type: "child-result", handle, callId, result }, () => undefined);
    };
    if (invocation.uncertain) {
      send(invocation.uncertain);
      return;
    }
    if (invocation.inflight >= 8) {
      send(failure(errors.invalidInput("命令并发子调用过多")));
      return;
    }
    invocation.inflight++;
    try {
      const signal = AbortSignal.any([invocation.context.signal, invocation.controller.signal, host.lifetime.signal]);
      send(
        await this.d.dispatcher().invokeCommandStep(invocation.context, capability, input, step, {
          signal,
          vaultInstance: invocation.vaultInstance,
        }),
      );
    } catch {
      send(
        failure(new HuhuError("INTERNAL", "子调用结果待核实", { retryable: false, details: { outcome: "unknown" } })),
      );
    } finally {
      invocation.inflight--;
    }
  }

  private async spawnHost(
    id: string,
    dir: string,
    main: string,
    descriptors: ExternalCommandDescriptor[],
  ): Promise<Host> {
    this.d.assertWritable();
    const selected = this.installed.get(id);
    const trusted = this.trusted()[id];
    if (!selected || !trusted || selected.digest !== trusted) throw errors.permissionDenied("外部扩展内容未经确认");
    const data = this.dataDir(id);
    const snapshot = mkdtempSync(path.join(tmpdir(), "huhu-plugin-host-"));
    const nodeBin = this.d.nodeBin ?? (process.env["HUHU_NODE_BIN"] || process.execPath);
    let child: ChildProcess;
    try {
      cpSync(dir, snapshot, { recursive: true, dereference: false });
      if (
        this.packageDigest(snapshot, selected.info.manifest.version) !== trusted ||
        this.contentDigest(id) !== trusted
      )
        throw errors.permissionDenied("外部扩展内容已变化");
      mkdirSync(data, { recursive: true });
      child = spawn(nodeBin, ["--input-type=module", "-e", PLUGIN_HOST_SCRIPT, "--", snapshot, main, data], {
        stdio: ["ignore", "ignore", "pipe", "ipc"],
        windowsHide: true,
        env: hostEnv(),
      });
    } catch (error) {
      rmSync(snapshot, { recursive: true, force: true });
      throw error;
    }
    const closed = new Promise<void>((resolve) => child.once("close", () => resolve()));
    const host: Host = {
      child,
      snapshot,
      commands: new Map(descriptors.map((command) => [command.commandId, command])),
      pending: new Map(),
      lifetime: new AbortController(),
      closed,
    };
    this.hosts.set(id, host);
    let stderr = "";
    child.stderr?.on("data", (d) => (stderr = (stderr + String(d)).slice(-2000)));
    let timer: NodeJS.Timeout | undefined;
    try {
      return await new Promise<Host>((resolve, rejectStart) => {
        let ready = false;
        timer = setTimeout(() => rejectStart(new Error("扩展启动超时")), READY_TIMEOUT_MS);
        child.on("message", (m: unknown) => {
          if (!m || typeof m !== "object") return;
          const message = m as Record<string, unknown>;
          if (ready) {
            this.receive(host, message);
            return;
          }
          if (message["type"] === "failed") {
            rejectStart(new Error(typeof message["error"] === "string" ? message["error"] : "扩展启动失败"));
          } else if (message["type"] === "ready") {
            const registered = message["commands"];
            if (
              !Array.isArray(registered) ||
              registered.length !== host.commands.size ||
              new Set(registered).size !== registered.length ||
              registered.some((command) => !host.commands.has(command))
            ) {
              rejectStart(new Error("扩展注册的命令与清单不一致"));
              return;
            }
            ready = true;
            resolve(host);
          }
        });
        child.on("error", rejectStart);
        child.on("exit", (code) => {
          host.lifetime.abort();
          if (!ready) return rejectStart(new Error(stderr.trim() || `扩展进程退出（${code ?? "?"}）`));
          if (!host.stop && this.hosts.get(id) === host)
            void this.d.plugins
              .markFailed(id, stderr.trim() || `扩展进程意外退出（${code ?? "?"}）`)
              .catch(() => undefined);
        });
        child.once("disconnect", () => host.lifetime.abort());
      });
    } catch (error) {
      await this.stopHost(id, host);
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  private stopHost(id: string, host: Host): Promise<void> {
    if (host.stop) return host.stop;
    host.stop = Promise.resolve().then(async () => {
      host.lifetime.abort();
      const terminate = (signal: NodeJS.Signals) => {
        if (host.child.exitCode === null && host.child.signalCode === null) host.child.kill(signal);
      };
      terminate("SIGTERM");
      const force = setTimeout(() => terminate("SIGKILL"), 500);
      let deadline: NodeJS.Timeout | undefined;
      try {
        await Promise.race([
          host.closed,
          new Promise<never>((_, rejectStop) => {
            deadline = setTimeout(
              () =>
                rejectStop(new HuhuError("INTERNAL", "无法确认扩展进程已退出", { details: { outcome: "unknown" } })),
              5_000,
            );
          }),
        ]);
        rmSync(host.snapshot, { recursive: true, force: true });
        if (this.hosts.get(id) === host) this.hosts.delete(id);
      } finally {
        clearTimeout(force);
        clearTimeout(deadline);
        delete host.stop;
      }
    });
    return host.stop;
  }
}
