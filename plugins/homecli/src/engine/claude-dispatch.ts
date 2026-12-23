import { execFile } from "node:child_process";
import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import {
  accessSync,
  constants,
  createReadStream,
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
import { nativeTerminalCodes, runArtifact } from "./codex-dispatch.js";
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

const exec = promisify(execFile);
const Id = z.string().regex(/^[\w.:-]{1,256}$/);
const Digest = z.string().regex(/^[a-f0-9]{64}$/);
const Identity = z.strictObject({ vaultId: Id, machineId: Id, sessionId: Id, coreId: Id, attempt: Id });
const Configuration = z.strictObject({
  command: z.string(),
  node: z.string(),
  helper: z.string(),
  args: z.array(z.string()),
  home: z.string(),
  config: z.string(),
  runs: z.string(),
  directories: Digest,
  model: z.string().optional(),
  effort: z.string().optional(),
  fast: z.boolean(),
  binaryStamp: Digest,
  helperStamp: Digest,
  nodeStamp: Digest,
  settingsStamp: Digest,
});
const Plan = Configuration.extend({ binarySha256: Digest, nativeChoiceBridge: z.literal(true) });
const Launch = z.strictObject({ identity: Identity, plan: Plan, threadId: z.uuid() });
const Owner = z.strictObject({ attempt: Id, address: Id, pid: z.int().positive() });
const Thread = Owner.extend({
  threadId: z.uuid(),
  socket: z
    .string()
    .refine((file) => path.isAbsolute(file) && Buffer.byteLength(file) <= 103)
    .optional(),
});
const Refusal = Owner.extend({ reason: Id });
const Completion = z.strictObject({
  threadId: z.uuid(),
  turnId: Id,
  status: z.enum(["completed", "failed", "interrupted"]),
  message: z.string().max(64000).optional(),
  allowEmpty: z.boolean(),
});
const Question = z.strictObject({ threadId: z.uuid(), turnId: Id, receipt: ExecutionReceiptSchema });
const StopWrite = z.strictObject({ fingerprint: Digest, threadId: z.uuid(), turnId: Id });
const AnswerAck = z.strictObject({ fingerprint: Digest });
type Control = z.infer<typeof Launch> & { secret: string; directory: string };
const signature = (key: string, purpose: string, data: unknown) =>
  createHmac("sha256", Buffer.from(key, "hex"))
    .update(JSON.stringify([purpose, data]))
    .digest("hex");
const authentic = (actual: unknown, expected: string) =>
  typeof actual === "string" &&
  Digest.safeParse(actual).success &&
  timingSafeEqual(Buffer.from(actual, "hex"), Buffer.from(expected, "hex"));
const pipe = (secret: string) => "\\\\.\\pipe\\huhu-claude-" + signature(secret, "socket", 1);
const unavailable = (reason: string) =>
  new HuhuError("HEADLESS_UNSUPPORTED", "无法核验 Claude Code 受控派遣，请检查双向流支持、程序和独立配置目录。", {
    details: { reason },
  });

export interface ClaudeDispatchOptions {
  root: string;
  binary?: string | undefined;
  helper?: string | undefined;
  nodeBin?: string | undefined;
  /** Private CLAUDE_CONFIG_DIR. The child's HOME is always separate. */
  home?: string | undefined;
  /** Inject the Node protocol fixture only in tests. */
  fixtureArgs?: string[] | undefined;
}

export function resolveClaudeOptions(
  options: ClaudeDispatchOptions,
  locate: () => string | undefined,
): ClaudeDispatchOptions {
  const binary = process.env["HUHU_CLAUDE_DISPATCH_BIN"];
  return {
    root: options.root,
    fixtureArgs: options.fixtureArgs,
    get binary() {
      return options.binary ?? binary ?? locate();
    },
    helper:
      options.helper ??
      process.env["HUHU_CLAUDE_DISPATCH_HELPER"] ??
      path.join(import.meta.dirname, "claude-dispatch-helper.cjs"),
    nodeBin: options.nodeBin ?? process.env["HUHU_NODE_BIN"] ?? process.execPath,
    home: options.home ?? process.env["HUHU_CLAUDE_DISPATCH_HOME"] ?? path.join(options.root, "config"),
  };
}

function nested(parent: string, child: string) {
  const rel = path.relative(parent, child);
  return !path.isAbsolute(rel) && rel !== ".." && !rel.startsWith(".." + path.sep);
}
const overlap = (a: string, b: string) => nested(a, b) || nested(b, a);
function canonical(candidate: string) {
  if (!path.isAbsolute(candidate)) throw unavailable("controlled_home_unsafe");
  let cursor = path.resolve(candidate);
  while (!lstatSync(cursor, { throwIfNoEntry: false })) {
    const parent = path.dirname(cursor);
    if (parent === cursor) throw unavailable("controlled_home_unsafe");
    cursor = parent;
  }
  return path.resolve(realpathSync(cursor), path.relative(cursor, candidate));
}

function directories(options: ClaudeDispatchOptions) {
  const root = canonical(options.root);
  const config = canonical(options.home ?? path.join(root, "config"));
  const home = path.join(root, "home");
  const runs = path.join(root, "runs");
  const originals = [path.join(homedir(), ".claude"), process.env["CLAUDE_CONFIG_DIR"]]
    .filter((v): v is string => !!v)
    .map(canonical);
  const paths = [root, home, config, runs];
  if (
    paths.some((p) => overlapsGlobalAgentConfig(p)) ||
    originals.some((global) => paths.some((p) => overlap(p, global))) ||
    nested(config, root) ||
    overlap(config, home) ||
    overlap(config, runs) ||
    [options.root, options.home].some((p) => p && lstatSync(p, { throwIfNoEntry: false })?.isSymbolicLink()) ||
    paths.some((p) => canonical(p) !== p || lstatSync(p, { throwIfNoEntry: false })?.isSymbolicLink())
  )
    throw unavailable("controlled_home_unsafe");
  const stamps = paths.map((p) => {
    mkdirSync(p, { recursive: true, mode: 0o700 });
    const s = lstatSync(p, { bigint: true });
    if (
      !s.isDirectory() ||
      realpathSync(p) !== p ||
      (process.platform !== "win32" && (Number(s.uid) !== process.getuid?.() || (s.mode & 0o077n) !== 0n))
    )
      throw unavailable("controlled_home_unsafe");
    return [p, String(s.dev), String(s.ino), String(s.birthtimeNs)];
  });
  return { home, config, runs, directories: launchHash(stamps) };
}

function stamp(file: string) {
  const s = lstatSync(file, { bigint: true });
  if (!s.isFile()) throw unavailable("provider_binary_unsafe");
  return launchHash([file, String(s.dev), String(s.ino), String(s.size), String(s.mtimeNs), String(s.ctimeNs)]);
}

function signedFile<T>(control: Pick<Control, "secret" | "directory">, name: string, schema: z.ZodType<T>): T | null {
  try {
    const file = path.join(control.directory, name + ".json");
    const stat = lstatSync(file);
    if (!stat.isFile() || stat.size > 1_000_000) return null;
    const { data, mac } = JSON.parse(readFileSync(file, "utf8"));
    return authentic(mac, signature(control.secret, name, data)) ? schema.parse(data) : null;
  } catch {
    return null;
  }
}

// A mention in the output-format description does not prove streaming input support.
function supportsStreams(help: string) {
  const flags = help.split(/(?=--(?:input|output)-format\b)|\n\s*(?=(?:-\w,\s*)?--[\w-]+)/);
  return (
    /--print\b/.test(help) &&
    /--verbose\b/.test(help) &&
    ["input", "output"].every((name) =>
      flags.some((part) => new RegExp("^--" + name + "-format\\b").test(part) && /\bstream-json\b/.test(part)),
    )
  );
}

export class ClaudeDispatch implements ControlledProviderDriver {
  readonly provider = "claude";
  readonly adapterId = "claude-stream-json-v1";
  readonly modes = ["new", "existing"] as const;
  readonly answerIntents: NativeAnswerIntents;
  private readonly options: ClaudeDispatchOptions;
  private probe?: { key: string; until: number; pending: Promise<string> };

  constructor(
    options: ClaudeDispatchOptions,
    private readonly settings: () => AgentSettingsFile,
  ) {
    this.options = resolveClaudeOptions(options, () => undefined);
    this.answerIntents = new NativeAnswerIntents(path.join(options.root, "native-answer-intents.json"));
  }

  get configured() {
    return !!this.options.binary && !!this.options.helper && ["win32", "linux", "darwin"].includes(process.platform);
  }

  private configuration(input: ControlledInput) {
    if (
      input.history ||
      input.resumeDispatchId ||
      ("resumeSessionId" in input && input.resumeSessionId) ||
      ("mcpAuthorization" in input && input.mcpAuthorization) ||
      ("profile" in input && input.profile === "workspace-write") ||
      ("taskMcp" in input && input.taskMcp)
    )
      throw unavailable("claude_mode_unsupported");
    const entry = entryOf(this.settings(), "claude");
    if (entry.enabled === false) throw new HuhuError("AGENT_DISABLED", "Claude Code 已停用");
    if (entry.args?.length) throw unavailable("controlled_arguments_unsupported");
    const { binary, helper, nodeBin, fixtureArgs = [] } = this.options;
    if (!binary || !path.isAbsolute(binary) || !statSync(binary, { throwIfNoEntry: false })?.isFile())
      throw unavailable("provider_not_installed");
    if (!helper || !path.isAbsolute(helper) || !statSync(helper, { throwIfNoEntry: false })?.isFile())
      throw unavailable("controlled_helper_missing");
    if (!nodeBin || !path.isAbsolute(nodeBin) || !this.configured)
      throw unavailable("controlled_configuration_unavailable");
    const model = input.model ?? entry.model;
    const effort = input.effort ?? entry.effort;
    const fast = input.fast ?? entry.fast ?? false;
    if (
      (model !== undefined && !/^[a-z0-9][a-z0-9._-]{0,99}$/i.test(model)) ||
      (effort !== undefined && !/^(low|medium|high|xhigh|max)$/.test(effort)) ||
      (fast && model !== "opus")
    )
      throw unavailable("claude_model_unsupported");
    const command = realpathSync(binary);
    const node = realpathSync(nodeBin);
    const paths = directories(this.options);
    for (const [name, value] of Object.entries(entry.env ?? {})) {
      if (name !== "CLAUDE_CONFIG_DIR" || canonical(value) !== paths.config)
        throw unavailable("dispatch_environment_unavailable");
    }
    if (process.platform === "win32" && [binary, command, node].some((p) => path.extname(p).toLowerCase() !== ".exe"))
      throw unavailable("native_executable_required");
    accessSync(command, constants.X_OK);
    accessSync(node, constants.X_OK);
    const script = realpathSync(helper);
    return Configuration.parse({
      ...paths,
      command,
      node,
      helper: script,
      args: fixtureArgs,
      ...(model && { model }),
      ...(effort && { effort }),
      fast,
      nodeStamp: stamp(node),
      binaryStamp: stamp(command),
      helperStamp: stamp(script),
      settingsStamp: launchHash(entry),
    });
  }

  private async verify(plan: z.infer<typeof Configuration>) {
    const { command, args, home, config } = plan;
    const env: NodeJS.ProcessEnv = {
      HOME: home,
      USERPROFILE: home,
      CLAUDE_CONFIG_DIR: config,
      PATH: process.env["PATH"],
      DISABLE_AUTOUPDATER: "1",
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
    };
    if (process.platform === "win32")
      for (const key of ["SystemRoot", "WINDIR", "TEMP", "TMP", "COMSPEC", "PATHEXT"]) env[key] = process.env[key];
    const run = async (flag: string) =>
      (
        await exec(command, [...args, flag], {
          cwd: home,
          env,
          timeout: 5000,
          windowsHide: true,
          maxBuffer: 256 * 1024,
        })
      ).stdout;
    const help = await run("--help").catch(() => {
      throw unavailable("claude_help_unavailable");
    });
    if (!supportsStreams(help))
      throw new HuhuError(
        "HEADLESS_UNSUPPORTED",
        "Claude Code 需要同时支持 stream-json 输入和输出，以及 --print 和 --verbose。",
        { details: { reason: "claude_bidirectional_stream_required" } },
      );
    if (!args.length) {
      const version = await run("--version").catch(() => {
        throw unavailable("provider_version_unavailable");
      });
      if (!/^\d+\.\d+\.\d+\s+\(Claude Code\)$/.test(version.trim())) throw unavailable("provider_version_unsupported");
      if (
        ![
          "--settings",
          "--permission-mode",
          "--session-id",
          "--replay-user-messages",
          "--strict-mcp-config",
          "--setting-sources",
          "--tools",
          "--no-session-persistence",
          "--disable-slash-commands",
          ...(plan.effort ? ["--effort"] : []),
        ].every((flag) => help.includes(flag))
      )
        throw unavailable("claude_control_protocol_unsupported");
    }
    const hash = createHash("sha256");
    for await (const block of createReadStream(command)) hash.update(block);
    if (stamp(command) !== plan.binaryStamp || stamp(plan.helper) !== plan.helperStamp)
      throw unavailable("provider_binary_changed");
    return hash.digest("hex");
  }

  async prepare(input: ControlledInput, approval?: WriteApproval) {
    if (approval) throw unavailable("workspace_write_profile_unsupported");
    try {
      const config = this.configuration(input);
      const key = launchHash(config);
      if (!this.probe || this.probe.key !== key || this.probe.until <= Date.now())
        this.probe = { key, until: Date.now() + 30000, pending: this.verify(config) };
      const binarySha256 = await this.probe.pending;
      return Plan.parse({ ...config, binarySha256, nativeChoiceBridge: true });
    } catch (error) {
      if (error instanceof HuhuError) throw error;
      throw unavailable("controlled_configuration_unavailable");
    }
  }

  async checkCapabilities(input: ControlledInput): Promise<ControlledCapabilities> {
    const { nativeChoiceBridge, binarySha256 } = await this.prepare(input);
    return { nativeChoiceBridge, binarySha256 };
  }

  private checkPlan(plan: z.infer<typeof Plan>) {
    const expected = Configuration.strip().parse(plan);
    const actual = this.configuration({ model: plan.model, effort: plan.effort, fast: plan.fast });
    if (launchHash(expected) !== launchHash(actual)) throw unavailable("controlled_configuration_changed");
  }

  start(plan: ControlledPlan, identity: ControlledIdentity, taskMcp?: TaskMcpDispatch) {
    if (taskMcp || "resume" in plan) throw unavailable("claude_mode_unsupported");
    const data = Launch.parse({ identity, plan, threadId: randomUUID() });
    this.checkPlan(data.plan);
    const directory = path.join(data.plan.runs, launchHash([identity.vaultId, identity.machineId, identity.attempt]));
    mkdirSync(directory, { mode: 0o700 });
    const secret = randomBytes(32).toString("hex");
    const options = { flag: "wx", mode: 0o600, flush: true };
    writeFileSync(path.join(directory, "key"), secret, options);
    const file = path.join(directory, "launch.json");
    writeFileSync(file, JSON.stringify({ data, mac: signature(secret, "launch", data) }), options);
    return [data.plan.node, data.plan.helper, file];
  }

  private control(vaultId: string, machineId: string, session: BoundSession): Control | null {
    try {
      const directory = path.join(
        realpathSync(this.options.root),
        "runs",
        launchHash([vaultId, machineId, session.attempt]),
      );
      const key = path.join(directory, "key");
      if (!lstatSync(directory).isDirectory() || !lstatSync(key).isFile()) return null;
      const secret = Digest.parse(readFileSync(key, "utf8"));
      const data = signedFile({ directory, secret }, "launch", Launch);
      if (!data || path.relative(path.dirname(directory), data.plan.runs) !== "") return null;
      const id = data.identity;
      if (
        id.vaultId !== vaultId ||
        id.machineId !== machineId ||
        id.attempt !== session.attempt ||
        id.coreId !== session.coreId ||
        id.sessionId !== session.id
      )
        return null;
      return { ...data, directory, secret };
    } catch {
      return null;
    }
  }

  startupFailure(vaultId: string, machineId: string, session: BoundSession) {
    const control = this.control(vaultId, machineId, session);
    const failure = control && signedFile(control, "startup-refusal", Refusal);
    return failure &&
      failure.attempt === session.attempt &&
      failure.address === session.address &&
      failure.pid === session.pid
      ? failure.reason
      : null;
  }

  private forSession(vaultId: string, machineId: string, session: BoundSession) {
    const control = this.control(vaultId, machineId, session);
    if (!control) return null;
    const thread = signedFile(control, "thread", Thread);
    if (
      !thread ||
      thread.threadId !== control.threadId ||
      thread.attempt !== session.attempt ||
      thread.address !== session.address ||
      thread.pid !== session.pid
    )
      return null;
    return { control, thread };
  }

  thread(vaultId: string, machineId: string, session: BoundSession) {
    const bound = this.forSession(vaultId, machineId, session);
    if (!bound) return null;
    return {
      threadId: bound.thread.threadId,
      canContinue:
        !signedFile(bound.control, "closed", Owner) &&
        !lstatSync(path.join(bound.control.directory, "active.json"), { throwIfNoEntry: false }),
    };
  }

  private bound(execution: ExecutionBinding, session: BoundSession & { generation?: string }) {
    if (!ExecutionBindingSchema.safeParse(execution).success) return null;
    const b = execution.sessionBinding;
    if (
      b.provider !== this.provider ||
      b.coreId !== session.coreId ||
      b.coreAddress !== session.address ||
      b.sessionId !== session.id ||
      (session.generation !== undefined && session.generation !== b.processGeneration)
    )
      return null;
    const bound = this.forSession(execution.vaultId, b.machineId, session);
    if (!bound || bound.thread.threadId !== b.nativeSessionId) return null;
    const generation = signedFile(bound.control, "generation", Digest);
    if (!generation && lstatSync(path.join(bound.control.directory, "generation.json"), { throwIfNoEntry: false }))
      return null;
    return generation && generation !== launchHash([b.processGeneration]) ? null : bound;
  }

  assertConfiguration(execution: ExecutionBinding, session: BoundSession) {
    const bound = this.bound(execution, session);
    if (!bound) throw unavailable("claude_binding_changed");
    this.checkPlan(bound.control.plan);
  }

  reconcile(execution: ExecutionBinding, session: BoundSession) {
    const bound = this.bound(execution, session);
    if (!bound) return null;
    const { control, thread } = bound;
    const proof = signedFile(control, runArtifact(execution, "receipt", 2), ProviderAcceptance);
    if (
      !proof?.nativeTurnId ||
      proof.id !== launchHash([thread.threadId, proof.nativeTurnId]) ||
      launchHash(execution) !== launchHash(proof.execution)
    )
      return null;
    const completion = signedFile(control, runArtifact(execution, "completed", 2), Completion);
    const terminalStatus =
      completion?.threadId === thread.threadId && completion.turnId === proof.nativeTurnId
        ? completion.status
        : undefined;
    return { proof, finished: !!terminalStatus, terminalStatus };
  }

  *readPendingReports(
    execution: ExecutionBinding,
    session: BoundSession,
    inputSha256: string,
    resultMode: "allow_no_update" | undefined,
    stopIntent: () => string | null,
  ): Iterable<PendingReport> {
    const evidence = this.reconcile(execution, session);
    if (!evidence || evidence.proof.inputSha256 !== inputSha256) return;
    const bound = this.bound(execution, session);
    if (!bound) return;
    const { control, thread } = bound;
    if (!evidence.finished) {
      for (const file of readdirSync(control.directory)) {
        if (!/^question-[a-f0-9]{64}\.json$/.test(file)) continue;
        const pending = signedFile(control, file.slice(0, -5), Question);
        if (!pending || pending.threadId !== thread.threadId || pending.turnId !== evidence.proof.nativeTurnId)
          continue;
        const { receipt } = pending;
        if (
          receipt.kind !== "question" ||
          receipt.payload.mode !== "native_deferred" ||
          launchHash(receipt.execution) !== launchHash(execution)
        )
          continue;
        const report = this.pendingReport(control, receipt);
        if (report) yield report;
      }
      return;
    }
    const completion = signedFile(control, runArtifact(execution, "completed", 2), Completion);
    if (completion?.threadId !== thread.threadId || completion.turnId !== evidence.proof.nativeTurnId) return;
    const report = this.pendingReport(
      control,
      this.terminalReceipt(execution, session, completion, resultMode, stopIntent),
    );
    if (report) yield report;
  }

  private terminalReceipt(
    execution: ExecutionBinding,
    session: BoundSession,
    completion: z.infer<typeof Completion>,
    resultMode: "allow_no_update" | undefined,
    stopIntent: () => string | null,
  ): ExecutionReceipt {
    const { threadId, turnId, status, message, allowEmpty } = completion;
    const receiptId = "claude-" + launchHash(["terminal", execution, threadId, turnId]);
    const base = { version: 1, receiptId, execution } as const;
    if (status === "failed") {
      return { ...base, kind: "failed", payload: { code: "claude_failed", message: "Claude Code 执行失败" } };
    }
    if (status === "interrupted") {
      const stopId = stopIntent();
      const stopped = stopId !== null && this.stopWritten({ execution, stopId }, session, turnId);
      return {
        ...base,
        kind: "failed",
        payload: stopped
          ? { code: nativeTerminalCodes.stopped, message: "用户已停止原生执行" }
          : { code: nativeTerminalCodes.interrupted, message: "原生执行被外部中断" },
      };
    }
    if (message) return { ...base, kind: "result", payload: { message } };
    if (allowEmpty && resultMode === "allow_no_update") return { ...base, kind: "no_update", payload: {} };
    return {
      ...base,
      kind: "failed",
      payload: { code: nativeTerminalCodes.unconfirmed, message: "原生执行已结束，结果待核实" },
    };
  }

  private pendingReport(control: Control, receipt: ExecutionReceipt): PendingReport | undefined {
    const ackName = "agent-ack-" + receipt.receiptId;
    const ack = signedFile(control, ackName, ExecutionReceiptAckSchema);
    if (validateExecutionReceiptAck(ack, "agent_received", executionReceiptIdentity(receipt))) return;
    return {
      receipt,
      acknowledge: (acknowledgement) => {
        if (validateExecutionReceiptAck(acknowledgement, "agent_received", executionReceiptIdentity(receipt)))
          putReceiptFile(
            path.join(control.directory, ackName + ".json"),
            { data: acknowledgement, mac: signature(control.secret, ackName, acknowledgement) },
            true,
          );
      },
    };
  }

  answerAccepted(input: NativeAnswer, session: BoundSession) {
    const bound = this.bound(input.execution, session);
    const fingerprint = answerFingerprint(input);
    return !!bound && signedFile(bound.control, "answer-ack-" + fingerprint, AnswerAck)?.fingerprint === fingerprint;
  }
  stopWritten(input: NativeStop, session: BoundSession, turnId: string): boolean {
    const { execution } = input;
    const bound = this.bound(execution, session);
    if (!bound) return false;
    const write = signedFile(bound.control, runArtifact(execution, "stop-write", 2), StopWrite);
    return (
      write?.threadId === bound.thread.threadId &&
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
    const check = () => this.assertConfiguration(input.execution, session);
    return {
      exchange(action: "submit" | "inspect"): Promise<S | "unknown"> {
        if (socket.destroyed) return Promise.resolve("unknown");
        if (kind === "answer" && action === "submit") check();
        const data = { operation: `${kind}.${action}`, ...input };
        const result = controlResponse(socket, nonce, secret, `${kind}-response`, schema);
        socket.end(JSON.stringify({ data, mac: signature(secret, "input", [nonce, data]) }) + "\n");
        return result;
      },
      close: () => socket.destroy(),
    };
  }

  async submit(
    execution: ExecutionBinding,
    session: BoundSession,
    signal: AbortSignal,
  ): Promise<{ submit(input: string, resultMode?: "allow_no_update"): void; close(): void } | null> {
    const connection = await this.open(execution, session, signal);
    if (!connection) return null;
    const { socket, nonce, secret } = connection;
    const check = () => this.assertConfiguration(execution, session);
    return {
      submit(input, resultMode) {
        check();
        const data = { execution, input, resultMode };
        socket.end(JSON.stringify({ data, mac: signature(secret, "input", [nonce, data]) }) + "\n");
      },
      close: () => socket.destroy(),
    };
  }

  private async open(execution: ExecutionBinding, session: BoundSession, signal: AbortSignal) {
    signal.throwIfAborted();
    const bound = this.bound(execution, session);
    if (!bound) return null;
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
