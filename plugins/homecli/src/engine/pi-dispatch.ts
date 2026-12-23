import { controlledEntry } from "./controlled-entry.js";
import { execFile } from "node:child_process";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import {
  accessSync,
  constants,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createConnection, type Socket } from "node:net";
import { homedir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import {
  errors,
  ExecutionBindingSchema,
  ExecutionReceiptAckSchema,
  ExecutionReceiptSchema,
  HuhuError,
  type ExecutionBinding,
  type ExecutionReceipt,
} from "@huhu/contracts";
import { executionReceiptIdentity, validateExecutionReceiptAck } from "@huhu/contracts/execution-receipt/engine";
import { z } from "zod";
import { entryOf, type AgentSettingsFile } from "../shared/settings.js";
import { launchHash } from "./launch-binding.js";
import { ProviderAcceptance } from "./dispatch-store.js";
import { putReceiptFile } from "./execution-receipts.js";
import { answerFingerprint, NativeAnswerIntents, NativeAnswerStatus, type NativeAnswer } from "./native-answer.js";
import { NativeStopStatus, stopFingerprint, type NativeStop } from "./native-stop.js";
import {
  overlapsGlobalAgentConfig,
  type BoundSession,
  type ControlledCapabilities,
  type ControlledIdentity,
  type ControlledInput,
  type ControlledPlan,
  type ControlledProviderDriver,
  type PendingReport,
  type TaskMcpDispatch,
  type WriteApproval,
} from "./controlled-provider.js";
import { nativeTerminalCodes, runArtifact } from "./codex-dispatch.js";

const exec = promisify(execFile);
const Id = z.string().regex(/^[A-Za-z0-9._-]{1,128}$/);
const Digest = z.string().regex(/^[a-f0-9]{64}$/);
const Identity = z.strictObject({ vaultId: Id, machineId: Id, sessionId: Id, coreId: Id, attempt: Id });
const Plan = z.strictObject({
  node: z.string(),
  helper: z.string(),
  command: z.string(),
  executable: z.string(),
  args: z.array(z.string()),
  home: z.string(),
  sessions: z.string(),
  model: z.string().optional(),
  effort: z.string().optional(),
  binarySha256: Digest,
  helperSha256: Digest,
  files: z.array(z.tuple([z.string(), Digest.nullable()])),
  settingsHash: Digest,
});
type PiPlan = z.infer<typeof Plan>;
const Launch = Identity.extend({ plan: Plan, secret: Digest, sessionDir: z.string() });
type Control = z.infer<typeof Launch> & { directory: string };
const Owner = z.strictObject({ attempt: Id, address: Id, pid: z.int().positive() });
const Thread = Owner.extend({
  threadId: Id,
  socket: z
    .string()
    .refine((file) => path.isAbsolute(file) && Buffer.byteLength(file) <= 103)
    .optional(),
});
const Refusal = Owner.extend({
  reason: z.enum([
    "pi_rpc_unavailable",
    "pi_rpc_protocol_unsupported",
    "provider_binary_changed",
    "launch_configuration_changed",
    "controlled_home_unsafe",
    "pi_model_unavailable",
    "pi_choice_bridge_unavailable",
  ]),
});
const Completion = z.strictObject({
  threadId: Id,
  turnId: Id,
  status: z.enum(["completed", "failed", "interrupted"]),
  message: z.string().max(64000).optional(),
  withoutFinal: z.boolean().optional(),
});
const Question = z.strictObject({ threadId: Id, turnId: Id, rpcId: Id, receipt: ExecutionReceiptSchema });
const Fingerprint = z.strictObject({ fingerprint: Digest });
const StopWrite = Fingerprint.extend({ threadId: Id, turnId: Id });
const Generation = z.strictObject({ processGeneration: Id });
export interface PiDispatchOptions {
  root: string;
  helper?: string | undefined;
  nodeBin?: string | undefined;
  binary?: string | undefined;
  home?: string | undefined;
  /** Injected only by local protocol fixtures. Never sourced from agent settings. */
  fixtureArgs?: string[] | undefined;
}

export function resolvePiOptions(options: PiDispatchOptions, locate: () => string | undefined): PiDispatchOptions {
  const binary = options.binary ?? process.env["HUHU_PI_DISPATCH_BIN"];
  return {
    ...options,
    helper:
      options.helper ??
      process.env["HUHU_PI_DISPATCH_HELPER"] ??
      path.join(import.meta.dirname, "pi-dispatch-helper.cjs"),
    nodeBin: options.nodeBin ?? process.env["HUHU_NODE_BIN"] ?? process.execPath,
    get binary() {
      return binary ?? locate();
    },
    home: options.home ?? process.env["HUHU_PI_DISPATCH_HOME"] ?? path.join(options.root, "pi-agent"),
  };
}

const unavailable = (reason = "controlled_configuration_unavailable", message = "当前配置无法验证 Pi 受控派发") =>
  new HuhuError("HEADLESS_UNSUPPORTED", message, { details: { reason } });
const signature = (key: string, purpose: string, data: unknown) =>
  createHmac("sha256", Buffer.from(key, "hex"))
    .update(JSON.stringify([purpose, data]))
    .digest("hex");
const authentic = (actual: unknown, expected: string) =>
  typeof actual === "string" &&
  Digest.safeParse(actual).success &&
  timingSafeEqual(Buffer.from(actual, "hex"), Buffer.from(expected, "hex"));
const pipe = (secret: string) => "\\\\.\\pipe\\huhu-pi-" + signature(secret, "socket", 1);
function signedFile<T>(control: Control, name: string, schema: z.ZodType<T>): T | null {
  try {
    const { data, mac } = JSON.parse(readFileSync(path.join(control.directory, name + ".json"), "utf8")) as {
      data: unknown;
      mac: unknown;
    };
    return authentic(mac, signature(control.secret, name, data)) ? schema.parse(data) : null;
  } catch {
    return null;
  }
}

function nested(parent: string, child: string) {
  const key = (s: string) => (process.platform === "linux" ? s : s.toLowerCase());
  const relative = path.relative(key(parent), key(child));
  return !path.isAbsolute(relative) && relative !== ".." && !relative.startsWith(".." + path.sep);
}

function unsafe() {
  return unavailable("controlled_home_unsafe", "Pi 需要独立于用户配置的私有运行目录");
}

function privateDirectory(directory: string) {
  if (!path.isAbsolute(directory)) throw unsafe();
  const missing: string[] = [];
  let base = path.resolve(directory);
  while (!lstatSync(base, { throwIfNoEntry: false })) {
    missing.unshift(path.basename(base));
    if (path.dirname(base) === base) throw unsafe();
    base = path.dirname(base);
  }
  // A system alias such as /tmp may be the nearest existing ancestor, never the private directory itself.
  if (!missing.length && lstatSync(base).isSymbolicLink()) throw unsafe();
  const physical = path.join(realpathSync(base), ...missing);
  if (overlapsGlobalAgentConfig(physical)) throw unsafe();
  for (const profile of [
    path.join(homedir(), ".pi"),
    process.env["PI_CODING_AGENT_DIR"],
    process.env["PI_CODING_AGENT_SESSION_DIR"],
  ]) {
    if (!profile) continue;
    const global = statSync(profile, { throwIfNoEntry: false }) ? realpathSync(profile) : path.resolve(profile);
    if (nested(global, physical) || nested(physical, global)) throw unsafe();
  }
  mkdirSync(physical, { recursive: true, mode: 0o700 });
  const info = lstatSync(physical);
  if (
    !info.isDirectory() ||
    path.relative(realpathSync(physical), physical) ||
    (process.platform !== "win32" && (info.uid !== process.getuid?.() || info.mode & 0o077))
  )
    throw unsafe();
  accessSync(physical, constants.R_OK | constants.W_OK | constants.X_OK);
  return physical;
}

function stamp(file: string): string | null {
  const info = lstatSync(file, { bigint: true, throwIfNoEntry: false });
  if (!info) return null;
  if (!info.isFile()) throw unavailable("provider_binary_changed");
  return launchHash([
    file,
    String(info.dev),
    String(info.ino),
    String(info.size),
    String(info.mtimeNs),
    String(info.ctimeNs),
  ]);
}

const sha = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex");

// Resolve managed Pi and npm shims to a concrete Node entry. No cmd.exe or PowerShell interpolation.
function resolveEntry(binary: string, tracked: Set<string>) {
  tracked.add(binary);
  const dir = path.dirname(binary);
  const wrapper = /\.(cmd|ps1)$/i.test(binary);
  const managed = path.join(dir, "pi-launcher.js");
  if (
    (wrapper || path.basename(binary) === "pi" || binary === managed) &&
    statSync(managed, { throwIfNoEntry: false })?.isFile() &&
    (binary === managed || readFileSync(binary, "utf8").includes("pi-launcher.js"))
  ) {
    const install = path.join(dir, "..", "install");
    const current = path.join(install, "current-version");
    const version = readFileSync(current, "utf8").trim();
    if (!/^\d+\.\d+\.\d+$/.test(version)) throw unavailable("provider_version_unsupported");
    tracked.add(realpathSync(managed));
    tracked.add(realpathSync(current));
    const pkg = path.join(install, "releases", version, "node_modules", "@earendil-works", "pi-coding-agent");
    const manifest = path.join(pkg, "package.json");
    tracked.add(realpathSync(manifest));
    const info = JSON.parse(readFileSync(manifest, "utf8")) as {
      name: string;
      version: string;
      bin: string | { pi: string };
    };
    const entry = realpathSync(path.resolve(pkg, typeof info.bin === "string" ? info.bin : info.bin.pi));
    if (
      info.name !== "@earendil-works/pi-coding-agent" ||
      info.version !== version ||
      !nested(realpathSync(pkg), entry)
    )
      throw unavailable();
    return entry;
  }
  if (wrapper) {
    const match =
      /node_modules[\\/](@(?:earendil-works|mariozechner))[\\/]pi-coding-agent[\\/]dist[\\/](?:bundle[\\/])?cli\.js/i.exec(
        readFileSync(binary, "utf8"),
      );
    if (!match) throw unavailable("native_executable_required", "无法验证 Pi 启动脚本，请指定实际程序或 Node 入口");
    return realpathSync(path.join(dir, match[0]));
  }
  return binary;
}

export class PiDispatch implements ControlledProviderDriver {
  readonly provider = "pi";
  readonly adapterId = "pi-rpc-v1";
  readonly modes = ["new", "existing"] as const;
  readonly answerIntents: NativeAnswerIntents;
  private readonly prepared = new WeakMap<ControlledPlan, string>();

  constructor(
    private readonly options: PiDispatchOptions,
    private readonly settings: () => AgentSettingsFile,
  ) {
    this.answerIntents = new NativeAnswerIntents(path.join(options.root, "pi-answer-intents.json"));
  }

  private configuration(input: ControlledInput): PiPlan {
    const entry = entryOf(this.settings(), "pi");
    if (entry.enabled === false) throw new HuhuError("AGENT_DISABLED", "Pi 已停用");
    if ("profile" in input && input.profile === "workspace-write")
      throw unavailable("workspace_write_bridge_unverified", "Pi 受控会话不支持工作区写入授权");
    if (input.history || input.resumeDispatchId) throw unavailable("resume_bridge_unverified", "Pi 不支持受控历史恢复");
    if (entry.args?.length || Object.keys(entry.env ?? {}).length || (input.fast ?? entry.fast)) throw unavailable();
    const model = input.model ?? entry.model;
    const effort = input.effort ?? entry.effort;
    if (
      (model !== undefined && !/^[\w][\w.-]*(?:\/[\w][\w.-]*)*$/.test(model)) ||
      (effort !== undefined && !/^(off|minimal|low|medium|high|xhigh|max)$/.test(effort))
    )
      throw errors.invalidInput("Pi 模型或推理强度无效");
    const { binary, home, helper: file, root, nodeBin = process.execPath, fixtureArgs = [] } = this.options;
    if (!binary || !path.isAbsolute(binary) || !statSync(binary, { throwIfNoEntry: false })?.isFile())
      throw unavailable("provider_not_installed", "找不到 Pi 程序");
    if (!file || !path.isAbsolute(file) || !statSync(file, { throwIfNoEntry: false })?.isFile())
      throw unavailable("controlled_helper_missing", "缺少 Pi 受控派发助手");
    try {
      if (!["win32", "linux", "darwin"].includes(process.platform) || !path.isAbsolute(nodeBin)) throw unavailable();
      if (
        !home ||
        !path.isAbsolute(home) ||
        !path.isAbsolute(root) ||
        !nested(root, home) ||
        !path.relative(root, home)
      )
        throw unsafe();
      const base = privateDirectory(root);
      const agent = path.resolve(base, path.relative(root, home));
      const sessions = path.join(base, "pi-sessions");
      const controls = path.join(base, "pi-controls");
      if ([sessions, controls].some((dir) => nested(dir, agent) || nested(agent, dir))) throw unsafe();
      for (const dir of [agent, sessions, controls]) {
        for (let item = dir; item !== base; item = path.dirname(item)) {
          if (!nested(base, item) || lstatSync(item, { throwIfNoEntry: false })?.isSymbolicLink()) throw unsafe();
        }
        if (path.relative(privateDirectory(dir), dir)) throw unsafe();
      }
      const node = realpathSync(nodeBin);
      const helper = realpathSync(file);
      const tracked = new Set([node, helper]);
      let executable = resolveEntry(controlledEntry(binary, "pi"), tracked);
      tracked.add(executable);
      const script = /\.[cm]?js$/i.test(executable);
      const command = script ? node : executable;
      if (process.platform === "win32" && ![node, command].every((item) => /\.exe$/i.test(item)))
        throw unavailable("native_executable_required");
      accessSync(command, constants.X_OK);
      if (fixtureArgs.length) {
        if (script || command !== node || !path.isAbsolute(fixtureArgs[0]!)) throw unavailable();
        executable = realpathSync(fixtureArgs[0]!);
        tracked.add(executable);
      }
      accessSync(node, constants.X_OK);
      const auth = lstatSync(path.join(agent, "auth.json"), { throwIfNoEntry: false });
      if (auth && (!auth.isFile() || (process.platform !== "win32" && auth.mode & 0o077))) throw unsafe();
      for (const key of ["settings.json", "models.json"]) tracked.add(path.join(agent, key));
      const files = Array.from(tracked, (item): [string, string | null] => [item, stamp(item)]);
      return {
        node,
        helper,
        command,
        executable,
        args: script ? [executable] : fixtureArgs.length ? [executable, ...fixtureArgs.slice(1)] : [],
        home: agent,
        sessions,
        ...(model && { model }),
        ...(effort && { effort }),
        files,
        binarySha256: sha(executable),
        helperSha256: sha(helper),
        settingsHash: launchHash(entry),
      };
    } catch (error) {
      if (error instanceof HuhuError) throw error;
      throw unavailable();
    }
  }

  private async probe(plan: PiPlan): Promise<ControlledCapabilities> {
    const env: NodeJS.ProcessEnv = {
      HOME: plan.home,
      USERPROFILE: plan.home,
      PI_CODING_AGENT_DIR: plan.home,
      PI_CODING_AGENT_SESSION_DIR: plan.sessions,
      PI_SKIP_VERSION_CHECK: "1",
    };
    if (plan.command === plan.node) env["ELECTRON_RUN_AS_NODE"] = "1";
    for (const name of ["PATH", "SystemRoot", "WINDIR", "TEMP", "TMP", "LANG"]) env[name] = process.env[name];
    const run = async (flag: string) => {
      try {
        const result = await exec(
          plan.command,
          [...plan.args, flag, "--agent-dir", plan.home, "--session-dir", plan.sessions, "--no-extensions", "--no-mcp"],
          {
            cwd: plan.home,
            env,
            windowsHide: true,
            timeout: 5000,
            maxBuffer: 256 * 1024,
          },
        );
        return result.stdout;
      } catch {
        throw unavailable("pi_rpc_unavailable", "无法探测 Pi，请检查程序和运行目录");
      }
    };
    const help = await run("--help");
    if (!/--mode\b[^\r\n]*\brpc\b/i.test(help) || !/--session-dir\b/.test(help) || !/--agent-dir\b/.test(help))
      throw unavailable("pi_rpc_protocol_unsupported", "此 Pi 缺少 RPC 模式或独立会话、配置目录参数，只能手动启动");
    // Check isolation flags independently of the version. A live session must still prove its tool set and each prompt.
    if (
      ![
        "--no-extensions",
        "--no-mcp",
        "--no-builtin-tools",
        "--tools",
        "--extension",
        "--no-context-files",
        "--no-skills",
        "--no-prompt-templates",
        "--no-themes",
      ].every((flag) => help.includes(flag))
    )
      throw unavailable("pi_rpc_protocol_unsupported", "此 Pi 无法隔离工具与扩展");
    this.verify(plan);
    return { nativeChoiceBridge: true, binarySha256: plan.binarySha256 };
  }

  async checkCapabilities(input: ControlledInput) {
    return this.probe(this.configuration(input));
  }

  async prepare(input: ControlledInput, approval?: WriteApproval): Promise<ControlledPlan> {
    if (approval) throw unavailable("workspace_write_bridge_unverified", "Pi 受控会话不支持工作区写入授权");
    const plan = this.configuration(input);
    await this.probe(plan);
    this.prepared.set(plan, launchHash(plan));
    return plan;
  }

  private verify(plan: PiPlan) {
    const current = this.configuration({
      ...(plan.model && { model: plan.model }),
      ...(plan.effort && { effort: plan.effort }),
    });
    if (launchHash(current) !== launchHash(plan))
      throw unavailable("provider_binary_changed", "Pi 程序或配置已变化，请重新选择");
  }

  private directory({ vaultId, machineId, attempt }: ControlledIdentity, base?: string) {
    const resolvedBase = base ?? realpathSync(this.options.root);
    return path.join(resolvedBase, "pi-controls", launchHash([vaultId, machineId, attempt]));
  }

  start(prepared: ControlledPlan, identity: ControlledIdentity, taskMcp?: TaskMcpDispatch) {
    if (taskMcp) throw errors.permissionDenied("Pi 不接受任务 MCP 授权");
    if (this.prepared.get(prepared) !== launchHash(prepared)) throw unavailable("launch_configuration_changed");
    this.prepared.delete(prepared);
    const plan = Plan.parse(prepared);
    this.verify(plan);
    Identity.parse(identity);
    const directory = this.directory(identity, path.dirname(plan.sessions));
    const sessionDir = path.join(plan.sessions, path.basename(directory));
    mkdirSync(directory, { mode: 0o700 });
    mkdirSync(sessionDir, { mode: 0o700 });
    const file = path.join(realpathSync(directory), "launch.json");
    const config = { ...identity, plan, sessionDir, secret: randomBytes(32).toString("hex") };
    writeFileSync(file, JSON.stringify(config), { flag: "wx", flush: true, mode: 0o600 });
    return [plan.node, plan.helper, file];
  }

  private control(vaultId: string, machineId: string, session: BoundSession): Control | null {
    const identity = { vaultId, machineId, sessionId: session.id, attempt: session.attempt, coreId: session.coreId };
    try {
      const directory = this.directory(identity);
      const saved = Launch.parse(JSON.parse(readFileSync(path.join(directory, "launch.json"), "utf8")));
      if (Object.entries(identity).some(([key, value]) => saved[key as keyof ControlledIdentity] !== value))
        return null;
      if (path.dirname(path.dirname(directory)) !== path.dirname(saved.plan.sessions)) return null;
      return { ...saved, directory };
    } catch {
      return null;
    }
  }

  startupFailure(vaultId: string, machineId: string, session: BoundSession) {
    const control = this.control(vaultId, machineId, session);
    const refusal = control && signedFile(control, "startup-refusal", Refusal);
    return refusal &&
      refusal.attempt === session.attempt &&
      refusal.address === session.address &&
      refusal.pid === session.pid
      ? refusal.reason
      : null;
  }

  private forSession(vaultId: string, machineId: string, session: BoundSession) {
    const control = this.control(vaultId, machineId, session);
    const thread = control && signedFile(control, "thread", Thread);
    return control &&
      thread &&
      thread.attempt === session.attempt &&
      thread.address === session.address &&
      thread.pid === session.pid
      ? { control, thread }
      : null;
  }

  thread(vaultId: string, machineId: string, session: BoundSession) {
    const bound = this.forSession(vaultId, machineId, session);
    if (!bound) return null;
    return { threadId: bound.thread.threadId, canContinue: !signedFile(bound.control, "closed", Owner) };
  }

  private bound(execution: ExecutionBinding, session: BoundSession) {
    if (!ExecutionBindingSchema.safeParse(execution).success) return null;
    const b = execution.sessionBinding;
    if (
      b.provider !== this.provider ||
      b.sessionId !== session.id ||
      b.coreId !== session.coreId ||
      b.coreAddress !== session.address ||
      !Id.safeParse(b.processGeneration).success ||
      ("generation" in session && session.generation !== b.processGeneration)
    )
      return null;
    const bound = this.forSession(execution.vaultId, b.machineId, session);
    if (!bound || bound.thread.threadId !== b.nativeSessionId) return null;
    const generation = signedFile(bound.control, "generation", Generation);
    if (generation && generation.processGeneration !== b.processGeneration) return null;
    return bound;
  }

  assertConfiguration(execution: ExecutionBinding, session: BoundSession) {
    const bound = this.bound(execution, session);
    if (!bound) throw unavailable("binding_unverified");
    this.verify(bound.control.plan);
  }

  private evidence(execution: ExecutionBinding, session: BoundSession) {
    const bound = this.bound(execution, session);
    if (!bound) return null;
    const { control, thread } = bound;
    const proof = signedFile(control, runArtifact(execution, "receipt", 2), ProviderAcceptance);
    if (
      !proof?.nativeTurnId ||
      launchHash(proof.execution) !== launchHash(execution) ||
      proof.id !== launchHash([thread.threadId, proof.nativeTurnId])
    )
      return null;
    const done = signedFile(control, runArtifact(execution, "completed", 2), Completion);
    return {
      control,
      proof,
      completion: done?.turnId === proof.nativeTurnId && done.threadId === thread.threadId ? done : null,
    };
  }

  reconcile(execution: ExecutionBinding, session: BoundSession) {
    const evidence = this.evidence(execution, session);
    return (
      evidence && {
        proof: evidence.proof,
        finished: !!evidence.completion,
        terminalStatus: evidence.completion?.status,
      }
    );
  }

  *readPendingReports(
    execution: ExecutionBinding,
    session: BoundSession,
    inputSha256: string,
    resultMode: "allow_no_update" | undefined,
    stopIntent: () => string | null,
  ): Iterable<PendingReport> {
    const evidence = this.evidence(execution, session);
    if (!evidence || evidence.proof.inputSha256 !== inputSha256) return;
    const { control, proof, completion } = evidence;
    if (!completion) {
      if (
        signedFile(control, "closed", Owner) ||
        signedFile(control, runArtifact(execution, "stop-write", 2), StopWrite)
      )
        return;
      for (const file of readdirSync(control.directory).sort()) {
        if (!/^report-pi-[a-f0-9]{64}\.json$/.test(file)) continue;
        const question = signedFile(control, file.slice(0, -5), Question);
        if (
          !question ||
          question.threadId !== execution.sessionBinding.nativeSessionId ||
          question.turnId !== proof.nativeTurnId
        )
          continue;
        const { receipt } = question;
        if (
          "report-" + receipt.receiptId + ".json" !== file ||
          receipt.kind !== "question" ||
          receipt.payload.mode !== "native_deferred" ||
          launchHash(receipt.execution) !== launchHash(execution)
        )
          continue;
        if (
          signedFile(control, "resolved-" + receipt.receiptId, Fingerprint)?.fingerprint === receipt.receiptId.slice(3)
        )
          continue;
        const pending = this.pending(control, receipt);
        if (pending) yield pending;
      }
      return;
    }
    const { threadId, turnId, status, message } = completion;
    const base = {
      version: 1,
      receiptId: "pi-" + launchHash(["terminal", execution, threadId, turnId]),
      execution,
    } as const;
    let receipt: ExecutionReceipt;
    if (status === "interrupted") {
      const stopId = stopIntent();
      const stopped = stopId !== null && this.stopWritten({ execution, stopId }, session, turnId);
      receipt = {
        ...base,
        kind: "failed",
        payload: stopped
          ? { code: nativeTerminalCodes.stopped, message: "用户已停止 Pi 执行" }
          : { code: nativeTerminalCodes.interrupted, message: "Pi 执行被外部中断" },
      };
    } else if (status === "failed")
      receipt = {
        ...base,
        kind: "failed",
        payload: { code: "pi_failed", message: "Pi 未能完成本轮执行，请检查模型与授权" },
      };
    else if (message) receipt = { ...base, kind: "result", payload: { message } };
    else if (completion.withoutFinal && resultMode === "allow_no_update")
      receipt = { ...base, kind: "no_update", payload: {} };
    else
      receipt = {
        ...base,
        kind: "failed",
        payload: { code: nativeTerminalCodes.unconfirmed, message: "Pi 已结束，结果待核实" },
      };
    const pending = this.pending(control, receipt);
    if (pending) yield pending;
  }

  private pending(control: Control, receipt: ExecutionReceipt): PendingReport | undefined {
    const name = "agent-ack-" + receipt.receiptId;
    const identity = executionReceiptIdentity(receipt);
    if (validateExecutionReceiptAck(signedFile(control, name, ExecutionReceiptAckSchema), "agent_received", identity))
      return;
    return {
      receipt,
      acknowledge(ack) {
        if (!validateExecutionReceiptAck(ack, "agent_received", identity)) throw errors.invalidInput("执行回执不匹配");
        putReceiptFile(
          path.join(control.directory, name + ".json"),
          { data: ack, mac: signature(control.secret, name, ack) },
          true,
        );
      },
    };
  }

  answerAccepted(input: NativeAnswer, session: BoundSession) {
    const evidence = this.evidence(input.execution, session);
    const fingerprint = answerFingerprint(input);
    return (
      !!evidence && signedFile(evidence.control, "answer-ack-" + fingerprint, Fingerprint)?.fingerprint === fingerprint
    );
  }

  stopWritten(input: NativeStop, session: BoundSession, turnId: string) {
    const evidence = this.evidence(input.execution, session);
    if (!evidence || evidence.proof.nativeTurnId !== turnId) return false;
    const write = signedFile(evidence.control, runArtifact(input.execution, "stop-write", 2), StopWrite);
    return (
      write?.threadId === input.execution.sessionBinding.nativeSessionId &&
      write.turnId === turnId &&
      write.fingerprint === stopFingerprint(input)
    );
  }

  answer(input: NativeAnswer, session: BoundSession, signal: AbortSignal) {
    return this.connectControl("answer", NativeAnswerStatus, input, session, signal);
  }

  stop(input: NativeStop, session: BoundSession, signal: AbortSignal) {
    return this.connectControl("stop", NativeStopStatus, input, session, signal);
  }

  private async connectControl<S extends string>(
    kind: "answer" | "stop",
    schema: z.ZodType<S>,
    input: { execution: ExecutionBinding },
    session: BoundSession,
    signal: AbortSignal,
  ) {
    const connection = await this.open(input.execution, session, signal);
    if (!connection) return null;
    const { socket, nonce, secret } = connection;
    return {
      exchange(action: "submit" | "inspect"): Promise<S | "unknown"> {
        if (socket.destroyed) return Promise.resolve("unknown");
        const data = { operation: `${kind}.${action}`, ...input };
        const result = controlResponse(socket, nonce, secret, `${kind}-response`, schema);
        socket.end(JSON.stringify({ data, mac: signature(secret, "input", [nonce, data]) }) + "\n");
        return result;
      },
      close: () => socket.destroy(),
    };
  }

  async submit(execution: ExecutionBinding, session: BoundSession, signal: AbortSignal) {
    if (execution.sessionBinding.provider !== this.provider) return null;
    if (!this.bound(execution, session)) return null;
    this.assertConfiguration(execution, session);
    return this.connect(execution, session, signal);
  }

  private async connect(
    execution: ExecutionBinding,
    session: BoundSession,
    signal: AbortSignal,
  ): Promise<{ submit(input: string, resultMode?: "allow_no_update"): void; close(): void } | null> {
    const connection = await this.open(execution, session, signal);
    if (!connection) return null;
    const { socket, nonce, secret } = connection;
    let sent = false;
    return {
      submit(input, resultMode) {
        if (sent || socket.destroyed || signal.aborted) throw unavailable("binding_unverified");
        sent = true;
        const data = { execution, input, resultMode };
        socket.end(JSON.stringify({ data, mac: signature(secret, "input", [nonce, data]) }) + "\n");
      },
      close: () => socket.destroy(),
    };
  }

  private async open(execution: ExecutionBinding, session: BoundSession, signal: AbortSignal) {
    signal.throwIfAborted();
    const bound = this.bound(execution, session);
    if (!bound || signedFile(bound.control, "closed", Owner)) return null;
    const { secret } = bound.control;
    const endpoint = process.platform === "win32" ? pipe(secret) : bound.thread.socket;
    if (!endpoint) return null;
    const nonce = randomBytes(32).toString("hex");
    const socket = createConnection(endpoint);
    const abort = () => socket.destroy();
    signal.addEventListener("abort", abort, { once: true });
    socket.once("close", () => signal.removeEventListener("abort", abort));
    socket.on("error", () => socket.destroy());
    const authenticated = await authenticate(socket, nonce, secret);
    if (!authenticated || signal.aborted) {
      socket.destroy();
      return null;
    }
    return { socket, nonce, secret };
  }
}

function controlResponse<S extends string>(
  socket: Socket,
  nonce: string,
  secret: string,
  purpose: string,
  schema: z.ZodType<S>,
): Promise<S | "unknown"> {
  return new Promise((resolve) => {
    let buffer = "";
    const finish = (status: S | "unknown") => {
      clearTimeout(timer);
      socket.off("data", receive);
      socket.off("close", closed);
      resolve(status);
    };
    const closed = () => finish("unknown");
    const receive = (chunk: string) => {
      buffer += chunk;
      if (buffer.length > 256) finish("unknown");
      else if (buffer.endsWith("\n")) {
        try {
          const frame = JSON.parse(buffer) as { status: unknown; mac: unknown };
          const status = schema.parse(frame.status);
          finish(authentic(frame.mac, signature(secret, purpose, [nonce, status])) ? status : "unknown");
        } catch {
          finish("unknown");
        }
      }
    };
    const timer = setTimeout(() => finish("unknown"), 2_000);
    socket.once("close", closed).on("data", receive);
  });
}

function authenticate(socket: Socket, nonce: string, secret: string): Promise<boolean> {
  return new Promise((resolve) => {
    let buffer = "";
    const finish = (ok: boolean) => {
      clearTimeout(timer);
      socket.off("data", receive);
      socket.off("close", closed);
      resolve(ok);
    };
    const closed = () => finish(false);
    const receive = (chunk: string) => {
      buffer += chunk;
      if (buffer.length > 65) finish(false);
      else if (buffer.endsWith("\n")) finish(authentic(buffer.slice(0, -1), signature(secret, "ready", nonce)));
    };
    const timer = setTimeout(() => finish(false), 2_000);
    socket
      .setEncoding("utf8")
      .once("connect", () => socket.write(nonce + "\n"))
      .on("data", receive)
      .once("close", closed);
  });
}
