import { execFile } from "node:child_process";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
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
import { nativeTerminalCodes, runArtifact } from "./codex-dispatch.js";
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

const Id = z.string().regex(/^[A-Za-z0-9._-]{1,128}$/);
const Digest = z.string().regex(/^[a-f0-9]{64}$/);
const Identity = z.strictObject({ vaultId: Id, machineId: Id, sessionId: Id, coreId: Id, attempt: Id });
const Owner = z.strictObject({ attempt: Id, address: Id, pid: z.int().positive() });
const State = Owner.extend({ busy: z.boolean(), generation: Id.optional() });
const Thread = Owner.extend({
  threadId: Id,
  socket: z
    .string()
    .refine((file) => path.isAbsolute(file) && Buffer.byteLength(file) <= 103)
    .optional(),
});
const Refusal = Owner.extend({
  reason: z.enum([
    "agy_login_required",
    "provider_binary_changed",
    "provider_acceptance_unavailable",
    "controlled_configuration_unavailable",
  ]),
});
const StopWrite = z.strictObject({ fingerprint: Digest, threadId: Id, turnId: Id });
const AnswerAck = z.strictObject({ fingerprint: Digest, turnId: Id });
const Source = z.strictObject({ threadId: Id, turnId: Id });
const Question = Source.extend({ receipt: ExecutionReceiptSchema });
const Completion = Source.extend({
  status: z.enum(["completed", "failed", "interrupted"]),
  message: z.string().max(64000).regex(/\S/).optional(),
  noUpdate: z.boolean().optional(),
  stop: Digest.optional(),
});
const Handshake = z.object({
  event: z.literal("init"),
  conversation_id: Id.optional(),
  session_id: Id.optional(),
  init: z.object({
    cwd: z.string(),
    permission_mode: z.literal("read-only"),
    capabilities: z.object({
      correlated_turns: z.literal(true),
      deferred_choice: z.literal(true),
      cancel_turn: z.literal(true),
      terminal_result: z.literal(true),
    }),
  }),
});
const Config = z.strictObject({
  node: z.string(),
  command: z.string(),
  helper: z.string(),
  home: z.string(),
  args: z.array(z.string()),
  model: Id.optional(),
  effort: Id.optional(),
  binaryStamp: Digest,
  helperStamp: Digest,
  nodeStamp: Digest,
  settingsStamp: Digest,
  homeStamp: Digest,
});
function streamArgs({ model, effort }: z.infer<typeof Config>) {
  return [
    "--print",
    "--input-format",
    "stream-json",
    "--output-format",
    "stream-json",
    "--sandbox",
    "--disable-slash-commands",
    ...(model ? ["--model", model] : []),
    ...(effort ? ["--effort", effort] : []),
  ];
}
const Plan = Config.extend({ binarySha256: Digest, helperSha256: Digest, nativeChoiceBridge: z.boolean() });
const Launch = Identity.extend({ secret: Digest, plan: Plan, mac: Digest });
function launchMac(secret: string, identity: ControlledIdentity, plan: z.infer<typeof Plan>) {
  return signature(secret, "launch", [
    identity.vaultId,
    identity.machineId,
    identity.sessionId,
    identity.coreId,
    identity.attempt,
    plan,
  ]);
}
type Control = z.infer<typeof Launch> & { directory: string };
const unavailable = (reason = "controlled_configuration_unavailable") =>
  new HuhuError("HEADLESS_UNSUPPORTED", "无法核验 AGY 受控派发，请检查配置或手动启动", { details: { reason } });
const exec = promisify(execFile);

export interface AgyDispatchOptions {
  root: string;
  nodeBin?: string | undefined;
  binary?: string | undefined;
  home?: string | undefined;
  helper?: string | undefined;
  /** Host attestation for an installation with correlated choice and cancellation support.
   * Stock stream-json does not support control_request/control_response. Never infer this from --help. */
  verifiedBridge?: {
    platform: NodeJS.Platform;
    arch: string;
    version: string;
    binarySha256: string;
    helperSha256: string;
  };
  /** Node protocol fixture only, never populated from CLI settings or the environment. */
  fixtureArgs?: string[];
}
export function resolveAgyOptions(options: AgyDispatchOptions, locate: () => string | undefined): AgyDispatchOptions {
  const binary = options.binary ?? process.env["HUHU_AGY_DISPATCH_BIN"];
  return {
    ...options,
    helper:
      options.helper ??
      process.env["HUHU_AGY_DISPATCH_HELPER"] ??
      path.join(import.meta.dirname, "agy-dispatch-helper.cjs"),
    nodeBin: options.nodeBin ?? process.env["HUHU_NODE_BIN"],
    get binary() {
      return binary ?? locate();
    },
    home: options.home ?? process.env["HUHU_AGY_DISPATCH_HOME"] ?? path.join(options.root, "agy-home"),
  };
}

function nested(parent: string, child: string) {
  const relative = path.relative(parent, child);
  return !path.isAbsolute(relative) && relative !== ".." && !relative.startsWith(".." + path.sep);
}
function canonical(candidate: string): string {
  let cursor = path.resolve(candidate);
  while (!lstatSync(cursor, { throwIfNoEntry: false })) {
    const parent = path.dirname(cursor);
    if (parent === cursor) throw unavailable("controlled_home_unsafe");
    cursor = parent;
  }
  const resolved = path.resolve(realpathSync(cursor), path.relative(cursor, candidate));
  return process.platform === "darwin" ? resolved.toLowerCase() : resolved;
}
function privateDirectory(directory: string) {
  if (!path.isAbsolute(directory) || overlapsGlobalAgentConfig(directory)) throw unavailable("controlled_home_unsafe");
  const local = canonical(directory);
  for (const global of [homedir(), path.join(homedir(), ".gemini"), process.env["ANTIGRAVITY_CLI_HOME"]]) {
    if (!global) continue;
    const target = canonical(global);
    if (nested(local, target) || (global !== homedir() && nested(target, local)))
      throw unavailable("controlled_home_unsafe");
  }
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const info = lstatSync(directory);
  if (
    !info.isDirectory() ||
    canonical(directory) !== local ||
    (process.platform !== "win32" && (info.uid !== process.getuid?.() || (info.mode & 0o077) !== 0))
  )
    throw unavailable("controlled_home_unsafe");
  return realpathSync(directory);
}
function stamp(file: string) {
  const s = lstatSync(file, { bigint: true });
  if (!s.isFile()) throw unavailable();
  return launchHash([file, String(s.dev), String(s.ino), String(s.size), String(s.mtimeNs), String(s.ctimeNs)]);
}
async function checksum(file: string) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest("hex");
}
const signature = (key: string, purpose: string, data: unknown) =>
  createHmac("sha256", Buffer.from(key, "hex"))
    .update(JSON.stringify([purpose, data]))
    .digest("hex");
const authentic = (actual: unknown, expected: string) =>
  typeof actual === "string" &&
  Digest.safeParse(actual).success &&
  timingSafeEqual(Buffer.from(actual, "hex"), Buffer.from(expected, "hex"));
const pipe = (secret: string) => "\\\\.\\pipe\\huhu-agy-" + signature(secret, "socket", 1);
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

export class AgyDispatch implements ControlledProviderDriver {
  readonly provider = "agy";
  readonly adapterId = "agy-controlled-v2";
  get usesAcp() {
    return process.platform === "darwin" && !this.options.verifiedBridge && !this.options.fixtureArgs?.length;
  }
  readonly modes = ["new", "existing"] as const;
  readonly answerIntents: NativeAnswerIntents;
  private readonly prepared = new WeakMap<ControlledPlan, string>();
  constructor(
    private readonly options: AgyDispatchOptions,
    private readonly settings: () => AgentSettingsFile,
  ) {
    this.answerIntents = new NativeAnswerIntents(path.join(options.root, "native-answer-intents.json"));
  }

  private configuration(input: ControlledInput) {
    const entry = entryOf(this.settings(), "agy");
    if (entry.enabled === false) throw new HuhuError("AGENT_DISABLED", "AGY 已停用");
    if ("taskMcp" in input && input.taskMcp) throw unavailable("task_mcp_unsupported");
    if (input.history || input.resumeDispatchId) throw unavailable("resume_bridge_unverified");
    if ((input.fast ?? entry.fast) || entry.args?.length || Object.keys(entry.env ?? {}).length) throw unavailable();
    const model = input.model ?? entry.model;
    const effort = input.effort ?? entry.effort;
    if (
      (model !== undefined && !Id.safeParse(model).success) ||
      (effort !== undefined && !/^(none|low|medium|high|xhigh|max)$/.test(effort))
    )
      throw errors.invalidInput("AGY 模型或推理强度无效");
    const {
      root,
      binary,
      helper: file,
      home: profile = path.join(root, "agy-home"),
      nodeBin = process.execPath,
      fixtureArgs = [],
    } = this.options;
    if (!binary) throw unavailable("provider_not_installed");
    if (!file) throw unavailable("controlled_helper_missing");
    try {
      if (
        !["linux", "win32", "darwin"].includes(process.platform) ||
        ![root, binary, file, profile, nodeBin].every(path.isAbsolute)
      )
        throw unavailable();
      if (!statSync(binary, { throwIfNoEntry: false })?.isFile()) throw unavailable("provider_not_installed");
      if (!statSync(file, { throwIfNoEntry: false })?.isFile()) throw unavailable("controlled_helper_missing");
      const command = realpathSync(binary),
        helper = realpathSync(file),
        node = realpathSync(nodeBin);
      if (process.platform === "win32" && [binary, command, node].some((f) => path.extname(f).toLowerCase() !== ".exe"))
        throw unavailable("native_executable_required");
      if (fixtureArgs.length && command !== realpathSync(process.execPath)) throw unavailable();
      for (const item of [command, node]) accessSync(item, constants.X_OK);
      accessSync(helper, constants.R_OK);

      const base = privateDirectory(root);
      if (nested(canonical(profile), canonical(base))) throw unavailable("controlled_home_unsafe");
      const home = privateDirectory(profile);
      if (nested(home, base) || nested(home, helper) || nested(home, command))
        throw unavailable("controlled_home_unsafe");
      const s = statSync(home, { bigint: true });
      return Config.parse({
        node,
        command,
        helper,
        home,
        args: [...fixtureArgs],
        ...(model && { model }),
        ...(effort && { effort }),
        binaryStamp: stamp(command),
        helperStamp: stamp(helper),
        nodeStamp: stamp(node),
        settingsStamp: launchHash(entry),
        homeStamp: launchHash([home, String(s.dev), String(s.ino), String(s.birthtimeNs)]),
      });
    } catch (error) {
      if (error instanceof HuhuError) throw error;
      throw unavailable();
    }
  }

  private async probe(config: z.infer<typeof Config>) {
    const { command, helper, args, home } = config;
    const env: NodeJS.ProcessEnv = {
      HOME: home,
      USERPROFILE: home,
      ANTIGRAVITY_CLI_HOME: home,
      PATH: process.env["PATH"],
    };
    if (process.platform === "win32") {
      for (const key of ["SystemRoot", "WINDIR", "PATHEXT", "COMSPEC"]) env[key] = process.env[key];
      env["LOCALAPPDATA"] = env["APPDATA"] = home;
    }
    const run = async (...flags: string[]) => {
      const probe = exec(command, [...args, ...flags], {
        cwd: home,
        env,
        windowsHide: true,
        timeout: 4000,
        maxBuffer: 128 * 1024,
        killSignal: "SIGKILL",
      });
      probe.child.stdin?.end();
      const { stdout, stderr } = await probe;
      return (flags.includes("--help") ? stdout + "\n" + stderr : stdout).trim();
    };
    try {
      const help = await run("--help");
      if (this.usesAcp && /^\s*acp\s/m.test(help)) {
        if (config.effort) throw unavailable("provider_option_unsupported");
        accessSync("/usr/bin/sandbox-exec", constants.X_OK);
        const acp = await run("acp", "--help");
        if (!/Agent Client Protocol/.test(acp) || !/^\s*--sandbox\b/m.test(acp))
          throw unavailable("provider_acceptance_unavailable");
        const binarySha256 = await checksum(command);
        const helperSha256 = await checksum(helper);
        if (stamp(command) !== config.binaryStamp || stamp(helper) !== config.helperStamp)
          throw unavailable("provider_binary_changed");
        return { nativeChoiceBridge: false as const, binarySha256, helperSha256 };
      }
      const option = (name: string) => new RegExp("^\\s*--" + name + "(?=\\s|=|$)(.*)$", "m").exec(help)?.[1];
      if (
        option("print") === undefined ||
        !["input-format", "output-format"].every((flag) => /\bstream-json\b/.test(option(flag) ?? ""))
      )
        throw unavailable("manual_launch_only");
      if ((config.model && option("model") === undefined) || (config.effort && option("effort") === undefined))
        throw unavailable("provider_option_unsupported");
      const verified = this.options.verifiedBridge;
      if (!args.length && !verified) throw unavailable("manual_launch_only");
      if (
        !args.length &&
        (verified!.platform !== process.platform ||
          verified!.arch !== process.arch ||
          !verified!.version ||
          (await run("--version")) !== verified!.version)
      )
        throw unavailable("provider_acceptance_unavailable");
      if (option("sandbox") === undefined || option("disable-slash-commands") === undefined)
        throw unavailable("provider_acceptance_unavailable");
      const binarySha256 = await checksum(command),
        helperSha256 = await checksum(helper);
      if (!args.length && (verified?.binarySha256 !== binarySha256 || verified?.helperSha256 !== helperSha256))
        throw unavailable("provider_binary_changed");
      // An empty stdin closes the probe without ever submitting a user turn.
      if (stamp(command) !== config.binaryStamp || stamp(helper) !== config.helperStamp)
        throw unavailable("provider_binary_changed");
      const greeting = Handshake.parse(JSON.parse(await run(...streamArgs(config))));
      if (
        !(greeting.conversation_id ?? greeting.session_id) ||
        (greeting.conversation_id && greeting.session_id && greeting.conversation_id !== greeting.session_id) ||
        !path.isAbsolute(greeting.init.cwd) ||
        path.relative(realpathSync(greeting.init.cwd), home) !== ""
      )
        throw unavailable("provider_acceptance_unavailable");
      if (stamp(command) !== config.binaryStamp || stamp(helper) !== config.helperStamp)
        throw unavailable("provider_binary_changed");
      return { nativeChoiceBridge: true as const, binarySha256, helperSha256 };
    } catch (error) {
      if (error instanceof HuhuError) throw error;
      throw unavailable("provider_acceptance_unavailable");
    }
  }
  async checkCapabilities(input: ControlledInput): Promise<ControlledCapabilities> {
    const { nativeChoiceBridge, binarySha256 } = await this.probe(this.configuration(input));
    return { nativeChoiceBridge, binarySha256 };
  }
  async prepare(input: ControlledInput, approval?: WriteApproval) {
    if (approval) throw unavailable("workspace_write_bridge_unverified");
    const config = this.configuration(input);
    const plan = { ...config, ...(await this.probe(config)) };
    this.prepared.set(plan, launchHash(plan));
    return plan;
  }
  private directory(vaultId: string, machineId: string, attempt: string) {
    return path.join(realpathSync(this.options.root), "agy-" + launchHash([vaultId, machineId, attempt]));
  }
  start(input: ControlledPlan, identity: ControlledIdentity, taskMcp?: TaskMcpDispatch): string[] {
    if (taskMcp) throw unavailable("task_mcp_unsupported");
    const plan = Plan.parse(input);
    if (this.prepared.get(input) !== launchHash(plan)) throw unavailable("launch_configuration_changed");
    this.prepared.delete(input);
    this.verify(plan);
    const binding = Identity.parse(identity);
    const directory = this.directory(binding.vaultId, binding.machineId, binding.attempt);
    if (nested(plan.home, directory) || nested(directory, plan.home)) throw unavailable("controlled_home_unsafe");
    mkdirSync(directory, { mode: 0o700 });
    const file = path.join(directory, "launch.json");
    const secret = randomBytes(32).toString("hex");
    writeFileSync(file, JSON.stringify({ ...binding, plan, secret, mac: launchMac(secret, binding, plan) }), {
      flag: "wx",
      mode: 0o600,
      flush: true,
    });
    return [plan.node, plan.helper, file];
  }
  private verify(plan: z.infer<typeof Plan>) {
    const { model, effort } = plan;
    const now = this.configuration({ ...(model && { model }), ...(effort && { effort }) });
    const { binarySha256, helperSha256 } = plan;
    const config = Config.strip().parse(plan);
    const pin = this.options.verifiedBridge;
    if (launchHash(now) !== launchHash(config) || plan.nativeChoiceBridge === this.usesAcp)
      throw unavailable("provider_binary_changed");
    if (
      plan.nativeChoiceBridge &&
      !plan.args.length &&
      (pin?.platform !== process.platform ||
        pin?.arch !== process.arch ||
        pin?.binarySha256 !== binarySha256 ||
        pin?.helperSha256 !== helperSha256)
    )
      throw unavailable("provider_binary_changed");
  }
  private control(vaultId: string, machineId: string, session: BoundSession): Control | null {
    try {
      const directory = this.directory(vaultId, machineId, session.attempt);
      const data = Launch.parse(JSON.parse(readFileSync(path.join(directory, "launch.json"), "utf8")));
      if (!authentic(data.mac, launchMac(data.secret, data, data.plan))) return null;
      if (
        data.vaultId !== vaultId ||
        data.machineId !== machineId ||
        data.attempt !== session.attempt ||
        data.sessionId !== session.id ||
        data.coreId !== session.coreId
      )
        return null;
      return { ...data, directory };
    } catch {
      return null;
    }
  }
  startupFailure(vaultId: string, machineId: string, session: BoundSession) {
    const ctrl = this.control(vaultId, machineId, session);
    const refusal = ctrl && signedFile(ctrl, "startup-refusal", Refusal);
    return refusal &&
      refusal.pid === session.pid &&
      refusal.address === session.address &&
      refusal.attempt === session.attempt
      ? refusal.reason
      : null;
  }
  private forSession(vaultId: string, machineId: string, session: BoundSession) {
    const control = this.control(vaultId, machineId, session);
    if (!control) return null;
    const thread = signedFile(control, "thread", Thread);
    if (
      !thread ||
      thread.attempt !== session.attempt ||
      thread.pid !== session.pid ||
      thread.address !== session.address
    )
      return null;
    return { control, thread };
  }
  thread(vaultId: string, machineId: string, session: BoundSession) {
    const bound = this.forSession(vaultId, machineId, session);
    if (!bound) return null;
    const state = signedFile(bound.control, "state", State);
    const canContinue =
      !!state &&
      state.attempt === session.attempt &&
      state.pid === session.pid &&
      state.address === session.address &&
      !state.busy &&
      !signedFile(bound.control, "closed", Owner);
    return { threadId: bound.thread.threadId, canContinue };
  }
  private bound(execution: ExecutionBinding, session: BoundSession & { generation?: string }) {
    if (!ExecutionBindingSchema.safeParse(execution).success) return null;
    const b = execution.sessionBinding;
    if (
      b.provider !== this.provider ||
      b.sessionId !== session.id ||
      b.coreId !== session.coreId ||
      b.coreAddress !== session.address ||
      !Id.safeParse(b.processGeneration).success ||
      (session.generation !== undefined && session.generation !== b.processGeneration)
    )
      return null;
    const bound = this.forSession(execution.vaultId, b.machineId, session);
    if (!bound || bound.thread.threadId !== b.nativeSessionId) return null;
    const generation = signedFile(bound.control, "state", State)?.generation;
    return generation && generation !== b.processGeneration ? null : bound;
  }
  assertConfiguration(execution: ExecutionBinding, session: BoundSession) {
    const bound = this.bound(execution, session);
    if (!bound) throw unavailable("binding_unverified");
    this.verify(bound.control.plan);
  }
  private evidence(execution: ExecutionBinding, session: BoundSession) {
    const bound = this.bound(execution, session);
    if (!bound) return null;
    const proof = signedFile(bound.control, runArtifact(execution, "receipt", 2), ProviderAcceptance);
    if (
      !proof?.nativeTurnId ||
      launchHash(proof.execution) !== launchHash(execution) ||
      proof.id !== launchHash([bound.thread.threadId, proof.nativeTurnId])
    )
      return null;
    const done = signedFile(bound.control, runArtifact(execution, "completed", 2), Completion);
    const completion = done?.threadId === bound.thread.threadId && done.turnId === proof.nativeTurnId ? done : null;
    return { ...bound, proof, completion };
  }
  reconcile(execution: ExecutionBinding, session: BoundSession) {
    const evidence = this.evidence(execution, session);
    return evidence
      ? { proof: evidence.proof, finished: !!evidence.completion, terminalStatus: evidence.completion?.status }
      : null;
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
    const { control, proof, thread, completion } = evidence;
    for (const file of readdirSync(control.directory).sort()) {
      const match = /^report-(agy-[a-f0-9]{64})\.json$/.exec(file);
      if (!match) continue;
      const question = signedFile(control, file.slice(0, -5), Question);
      if (!question || question.threadId !== thread.threadId || question.turnId !== proof.nativeTurnId) continue;
      const { receipt } = question;
      if (
        receipt.kind !== "question" ||
        receipt.payload.mode !== "native_deferred" ||
        match[1] !== receipt.receiptId ||
        launchHash(receipt.execution) !== launchHash(execution)
      )
        continue;
      const pending = this.pendingReport(control, receipt);
      if (pending) yield pending;
    }
    if (!completion) return;
    const { threadId, turnId, status, message } = completion;
    const base = {
      version: 1,
      execution,
      receiptId: "agy-" + launchHash(["terminal", execution, threadId, turnId]),
    } as const;
    let receipt: ExecutionReceipt;
    if (status === "completed" && message) receipt = { ...base, kind: "result", payload: { message } };
    else if (status === "completed" && completion.noUpdate && resultMode === "allow_no_update")
      receipt = { ...base, kind: "no_update", payload: {} };
    else if (status === "failed")
      receipt = { ...base, kind: "failed", payload: { code: "agy_failed", message: "AGY 报告本轮执行失败" } };
    else if (status === "interrupted") {
      const stopId = stopIntent();
      const stopped =
        stopId !== null &&
        completion.stop === stopFingerprint({ execution, stopId }) &&
        this.stopWritten({ execution, stopId }, session, turnId);
      receipt = {
        ...base,
        kind: "failed",
        payload: stopped
          ? { code: nativeTerminalCodes.stopped, message: "用户已停止原生执行" }
          : { code: nativeTerminalCodes.interrupted, message: "原生执行被外部中断" },
      };
    } else
      receipt = {
        ...base,
        kind: "failed",
        payload: { code: nativeTerminalCodes.unconfirmed, message: "原生执行已结束，结果待核实" },
      };
    const pending = this.pendingReport(control, receipt);
    if (pending) yield pending;
  }
  private pendingReport(control: Control, receipt: ExecutionReceipt): PendingReport | undefined {
    const name = "agent-ack-" + receipt.receiptId;
    const expected = executionReceiptIdentity(receipt);
    if (validateExecutionReceiptAck(signedFile(control, name, ExecutionReceiptAckSchema), "agent_received", expected))
      return;
    return {
      receipt,
      acknowledge(ack) {
        if (validateExecutionReceiptAck(ack, "agent_received", expected))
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
    if (!evidence) return false;
    const fingerprint = answerFingerprint(input);
    const ack = signedFile(evidence.control, "answer-ack-" + fingerprint, AnswerAck);
    return ack?.fingerprint === fingerprint && ack.turnId === evidence.proof.nativeTurnId;
  }
  stopWritten(input: NativeStop, session: BoundSession, turnId: string) {
    const evidence = this.evidence(input.execution, session);
    if (!evidence || evidence.proof.nativeTurnId !== turnId) return false;
    const write = signedFile(evidence.control, runArtifact(input.execution, "stop-write", 2), StopWrite);
    return (
      write?.threadId === evidence.thread.threadId &&
      write.turnId === turnId &&
      write.fingerprint === stopFingerprint(input) &&
      (!evidence.completion ||
        evidence.completion.status !== "interrupted" ||
        evidence.completion.stop === write.fingerprint)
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
    signal.throwIfAborted();
    if (
      !this.thread(execution.vaultId, execution.sessionBinding.machineId, session)?.canContinue ||
      this.evidence(execution, session)
    )
      return null;
    const connection = await this.open(execution, session, signal);
    if (!connection) return null;
    const { socket, nonce, secret } = connection;
    return {
      submit(input: string, resultMode?: "allow_no_update") {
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
