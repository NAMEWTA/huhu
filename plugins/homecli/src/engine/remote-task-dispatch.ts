import { createHash, randomBytes, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import {
  errors,
  ExecutionBindingSchema,
  ExecutionReceiptSchema,
  type ExecutionBinding,
  type ExecutionReceipt,
  type TaskFinalDispatchAdmission,
  type TaskFinalAnswerAdmission,
} from "@huhu/contracts";
import { executionReceiptIdentity, validateExecutionReceiptAck } from "@huhu/contracts/execution-receipt/engine";
import type { HerdrCore } from "@huhu/herdr-client";
import type { HuhuApi } from "@huhu/kernel";
import type { VaultFiles } from "@huhu/vault";
import { z } from "zod";
import { CodexNativeCompletion, CodexNativeThread, nativeTerminalCodes, runArtifact } from "./codex-dispatch.js";
import type { AgentDispatchResponseSchema, AgentDispatchTargetInfoSchema } from "./dispatch-capabilities.js";
import {
  DispatchHost,
  DispatchLookup,
  LaunchOptions,
  ProviderAcceptance,
  type DispatchInput,
} from "./dispatch-store.js";
import type { HcMachines } from "./hc-machines.js";
import { launchHash } from "./launch-binding.js";
import { answerFingerprint, NativeAnswerStatus, type NativeAnswer } from "./native-answer.js";
import { NativeStopStatus, stopFingerprint, type NativeStop } from "./native-stop.js";
import { remoteCodexCall, remoteCodexProfile, validRemoteSignature } from "./remote-native-transport.js";
import type { SpaceStore } from "./spaces.js";
import { selectTargetMachine, TargetMachine } from "./target-machine.js";

type Response = z.infer<typeof AgentDispatchResponseSchema>;
type TargetInfo = z.infer<typeof AgentDispatchTargetInfoSchema>;
const modelOptions = z.object({
  model: z
    .string()
    .regex(/^[A-Za-z0-9._-]{1,128}$/u)
    .optional(),
  effort: z.enum(["none", "minimal", "low", "medium", "high", "xhigh", "ultra"]).optional(),
  fast: z.boolean().optional(),
});
const workerSchema = z.object({
  id: z.string(),
  host: DispatchHost,
  root: z.string(),
  spaceId: z.string(),
  spaceRevision: z.int(),
  namespace: z.string(),
  secret: z.string(),
  configurationId: z.string(),
  options: modelOptions,
});
const entrySchema = z.object({
  worker: workerSchema,
  key: DispatchLookup,
  requestHash: z.string(),
  inputSha256: z.string(),
  acceptedAt: z.iso.datetime(),
  execution: ExecutionBindingSchema.nullable(),
  sending: z.boolean(),
  finalDelivered: z.boolean(),
  admissionBlocker: z.string().optional(),
  stopId: z.string().optional(),
  resultMode: z.literal("allow_no_update").optional(),
});
type Worker = z.infer<typeof workerSchema>;
type Entry = z.infer<typeof entrySchema>;
const saved = z.array(entrySchema);
const artifacts = z.array(z.object({ name: z.string(), envelope: z.object({ data: z.unknown(), mac: z.unknown() }) }));
const remoteAnswer = z.object({ authenticated: z.literal(true), nonce: z.string(), response: z.string().nullable() });
const codedReply = z.object({ status: z.unknown(), mac: z.string() });
const answerAck = z.strictObject({ fingerprint: z.string().regex(/^[a-f0-9]{64}$/u) });
const report = z.object({
  source: z.object({ kind: z.string(), threadId: z.string(), turnId: z.string() }),
  receipt: ExecutionReceiptSchema,
});
const same = (a: unknown, b: unknown) => launchHash(a) === launchHash(b);
const inner = (execution: ExecutionBinding): ExecutionBinding => ({
  ...execution,
  sessionBinding: { ...execution.sessionBinding, coreAddress: execution.sessionBinding.coreAddress.split("/").at(-1)! },
});
const scope = ({ vaultId, machineId, taskId, runId, attempt, dispatchId }: DispatchLookup) => ({
  vaultId,
  machineId,
  taskId,
  runId,
  attempt,
  dispatchId,
});

export class RemoteTaskDispatch {
  private readonly file: string;
  private readonly active = new Map<string, Promise<Response>>();
  private draining = false;

  constructor(
    private readonly deps: {
      files: VaultFiles;
      core: HerdrCore;
      spaces: SpaceStore;
      machines: HcMachines;
      vaultId: string;
      helper?: string;
      signal: AbortSignal;
      finalAdmission?: TaskFinalDispatchAdmission;
      finalAnswerAdmission?: TaskFinalAnswerAdmission;
    },
  ) {
    this.file = `.huhu/runtime/${deps.spaces.machineId}/homecli-task-dispatches.json`;
  }

  private records() {
    const file = this.deps.files.read(this.file);
    return file ? saved.parse(JSON.parse(file.bytes.toString("utf8"))) : [];
  }

  private async update<T>(edit: (records: Entry[]) => T) {
    return this.deps.files.withCommit([this.file], async (write) => {
      const records = this.records();
      const result = edit(records);
      await write(this.file, Buffer.from(JSON.stringify(records)));
      return result;
    });
  }

  private assertScope(input: { vaultId: string; machineId: string }) {
    if (input.vaultId !== this.deps.vaultId || input.machineId !== this.deps.spaces.machineId)
      throw errors.permissionDenied("原派遣的 Vault 或 Engine 设备");
  }

  private info(
    entry: Entry | undefined,
    status: Response["status"],
    reason: string,
    proof?: z.infer<typeof ProviderAcceptance>,
  ): Response {
    return {
      status,
      reason,
      acceptedAt: entry?.acceptedAt ?? null,
      execution: entry?.execution ?? null,
      ownerActive: Boolean(entry?.sending && !entry.finalDelivered),
      coreWrite: "not_sent",
      nativeWrite: proof ? "provider_accepted" : entry?.sending ? "unknown" : "not_sent",
      providerAcceptance: proof ?? null,
    };
  }

  private blocked(entry: Entry): Response {
    return { ...this.info(entry, "not_sent", "task_admission_revoked"), detail: entry.admissionBlocker };
  }

  private async connect(host: Worker["host"], signal?: AbortSignal) {
    const selected = await selectTargetMachine(this.deps.core, host.machineId, signal);
    if (selected.coreId !== host.coreId) throw errors.permissionDenied("原 HC Core 已变化");
    return new TargetMachine(selected, signal);
  }

  private async proof(worker: Worker, machine: TargetMachine, names: string[], dispatchId?: string) {
    const read = artifacts.safeParse(
      await remoteCodexCall(machine, worker.root, "read", worker.namespace, { names, dispatchId }),
    );
    return new Map(
      read.success
        ? read.data.flatMap(({ name, envelope }) =>
            validRemoteSignature(worker.secret, name, envelope.data, envelope.mac)
              ? [[name, envelope.data] as const]
              : [],
          )
        : [],
    );
  }

  private async bind(worker: Worker, machine: TargetMachine, signal?: AbortSignal) {
    const terminal = await this.deps.machines.terminal(worker.id, signal);
    const process = terminal.identity;
    if (!process.controlled || process.coreId !== worker.host.coreId || process.machineId !== worker.host.machineId)
      return undefined;
    const thread = CodexNativeThread.safeParse((await this.proof(worker, machine, ["thread"])).get("thread"));
    if (
      !thread.success ||
      thread.data.attempt !== worker.namespace ||
      thread.data.pid !== process.pid ||
      thread.data.address !== terminal.view.address.split("/").at(-1)
    )
      return undefined;
    return {
      binding: {
        ...worker.host,
        sessionId: worker.id,
        coreAddress: terminal.view.address,
        processGeneration: process.processGeneration,
        provider: "codex",
        nativeSessionId: thread.data.threadId,
      },
      pid: process.pid,
      protocol: thread.data.protocol,
      state: terminal.state,
    };
  }

  handles(spaceId: string) {
    return this.deps.spaces.listRemote().some((space) => space.id === spaceId);
  }
  has(dispatchId: string) {
    return this.records().some((entry) => entry.key.dispatchId === dispatchId);
  }

  workspaceStop(id: string, generation: string, spaceId: string) {
    const entry = this.records().findLast(
      (row) =>
        row.worker.id === id &&
        row.worker.spaceId === spaceId &&
        !row.finalDelivered &&
        row.sending &&
        row.execution?.sessionBinding.processGeneration === generation,
    );
    if (!entry?.execution) return;
    const { taskId, dispatchId, runId } = entry.execution;
    return { taskId, dispatchId, runId, stopId: entry.stopId ?? launchHash([dispatchId, runId, generation]) };
  }

  async targets(
    input: {
      vaultId: string;
      machineId: string;
      spaceId: string;
      options?: z.infer<typeof LaunchOptions> | undefined;
      taskMcp?: boolean | undefined;
    },
    request: AbortSignal,
  ): Promise<TargetInfo[]> {
    this.assertScope(input);
    const signal = AbortSignal.any([request, this.deps.signal]);
    signal.throwIfAborted();
    const found = this.deps.spaces.listRemote().find(({ id }) => id === input.spaceId);
    if (!found) return [];
    let remote:
      | {
          host: Worker["host"];
          machine: TargetMachine;
          profile: NonNullable<Awaited<ReturnType<typeof remoteCodexProfile>>>;
        }
      | undefined;
    let reason = this.deps.files.readOnly
      ? "read_only_vault"
      : input.options?.profile === "workspace-write"
        ? "workspace_write_profile_unsupported"
        : input.taskMcp
          ? "remote_mcp_unsupported"
          : !this.deps.helper
            ? "controlled_helper_missing"
            : "remote_directory_unavailable";
    if (
      this.deps.helper &&
      !this.deps.files.readOnly &&
      input.options?.profile !== "workspace-write" &&
      !input.taskMcp
    ) {
      try {
        const space = this.deps.spaces.remote(found.id, found.revision);
        const host = { machineId: space.machineId, coreId: space.coreId };
        reason = "remote_offline";
        const machine = await this.connect(host, signal);
        reason = "remote_bridge_unverified";
        const profile = await remoteCodexProfile(machine, space.root);
        if (profile) remote = { host, machine, profile };
      } catch {
        signal.throwIfAborted();
      }
    }
    const host = remote?.host;
    const rows: TargetInfo[] = (["codex", "claude", "pi", "agy"] as const).map((provider) => {
      const available = provider === "codex" && !!remote;
      return {
        mode: "new",
        provider,
        spaceId: found.id,
        spaceRevision: found.revision,
        binding: null,
        available,
        configurationId: available
          ? launchHash([host, found.root, found.revision, remote!.profile, modelOptions.parse(input.options ?? {})])
          : null,
        reason: available
          ? null
          : provider === "codex" || this.deps.files.readOnly
            ? reason
            : "remote_provider_unsupported",
        ...(host && { host }),
        profile: "read-only",
      };
    });
    if (!remote) return rows;
    const records = this.records();
    const workers = [
      ...new Map(
        records
          .filter(({ worker }) => worker.spaceId === found.id && worker.spaceRevision === found.revision)
          .map(({ worker }) => [worker.id, worker]),
      ).values(),
    ].slice(-12);
    for (const worker of workers) {
      const live = await this.bind(worker, remote.machine, signal).catch(() => undefined);
      if (!live || live.state !== "live") continue;
      const busy = records.some((run) => run.worker.id === worker.id && run.sending && !run.finalDelivered);
      rows.push({
        mode: "existing",
        provider: "codex",
        spaceId: found.id,
        spaceRevision: found.revision,
        configurationId: null,
        sessionId: worker.id,
        binding: live.binding,
        nativeSessionId: live.binding.nativeSessionId,
        host: worker.host,
        available: !busy,
        reason: busy ? "input_owned" : null,
        profile: "read-only",
      });
    }
    return rows;
  }

  async dispatch(input: DispatchInput, request: AbortSignal): Promise<Response> {
    this.assertScope(input);
    const signal = AbortSignal.any([request, this.deps.signal]);
    const hash = launchHash(input);
    const previous = this.records().find(({ key }) => key.dispatchId === input.dispatchId);
    if (previous && previous.requestHash !== hash) throw errors.idempotencyMismatch();
    if (previous?.admissionBlocker) return this.blocked(previous);
    if (!previous?.sending) {
      const reason = this.deps.files.readOnly
        ? "read_only_vault"
        : !this.deps.helper
          ? "controlled_helper_missing"
          : input.target.mode === "resume"
            ? "native_resume_evidence_unavailable"
            : !input.target.host
              ? "remote_directory_unavailable"
              : input.mcpAuthorization
                ? "remote_mcp_unsupported"
                : null;
      if (reason) return this.info(previous, "unsupported", reason);
    }
    if (this.active.has(input.dispatchId)) return this.info(previous, "unknown", "dispatch_in_progress");
    const result = this.advance(input, previous, hash, signal).finally(() => this.active.delete(input.dispatchId));
    this.active.set(input.dispatchId, result);
    return result;
  }

  private async advance(
    input: DispatchInput,
    previous: Entry | undefined,
    hash: string,
    signal: AbortSignal,
  ): Promise<Response> {
    if (previous?.sending) return this.inspect(input, signal);
    const { target } = input;
    if (target.mode === "resume" || !target.host || !target.spaceRevision)
      return this.info(previous, "unsupported", "native_resume_evidence_unavailable");
    const space = this.deps.spaces.remote(target.spaceId, target.spaceRevision);
    const host = { machineId: space.machineId, coreId: space.coreId };
    if (!same(host, target.host)) throw errors.permissionDenied("远端派遣目标已变化");
    if (target.mode === "new") {
      if (target.provider !== "codex") return this.info(previous, "unsupported", "remote_provider_unsupported");
      if (target.profile === "workspace-write")
        return this.info(previous, "unsupported", "workspace_write_profile_unsupported");
      if (target.cwd && target.cwd !== space.root)
        return this.info(previous, "unsupported", "remote_directory_unavailable");
    }
    const machine = await this.connect(host, signal);
    const profile = await remoteCodexProfile(machine, space.root);
    if (!profile) return this.info(previous, "unsupported", "remote_bridge_unverified");
    const options =
      target.mode === "new"
        ? modelOptions.parse({ model: target.model, effort: target.effort, fast: target.fast })
        : {};
    const configurationId = launchHash([host, space.root, space.revision, profile, options]);
    if (target.mode === "new" && target.configurationId !== configurationId)
      throw errors.versionConflict(String(space.revision));
    if (target.mode === "new" && (await machine.directory(space.os, space.root)) !== space.root)
      throw errors.versionConflict(String(space.revision));
    const namespace = launchHash([this.deps.vaultId, input.machineId, host, input.dispatchId]);
    const entry =
      previous ??
      (await this.update((records) => {
        const prior = records.find(({ key }) => key.dispatchId === input.dispatchId);
        if (prior) {
          if (prior.requestHash !== hash) throw errors.idempotencyMismatch();
          return prior;
        }
        const worker =
          target.mode === "existing"
            ? records.find((run) => run.worker.id === target.binding.sessionId && same(run.worker.host, host))?.worker
            : {
                id: `hc-terminal-${namespace.slice(0, 32)}`,
                host,
                root: space.root,
                spaceId: space.id,
                spaceRevision: space.revision,
                namespace,
                secret: randomBytes(32).toString("hex"),
                configurationId,
                options,
              };
        if (
          !worker ||
          worker.spaceId !== space.id ||
          worker.spaceRevision !== space.revision ||
          worker.root !== space.root
        )
          throw errors.permissionDenied("原远端 worker 与工作区不匹配");
        const next: Entry = {
          worker,
          key: scope(input),
          requestHash: hash,
          inputSha256: createHash("sha256").update(input.input).digest("hex"),
          execution: null,
          sending: false,
          finalDelivered: false,
          acceptedAt: new Date().toISOString(),
          ...(input.resultMode && { resultMode: input.resultMode }),
        };
        records.push(next);
        return next;
      }));
    if (entry.admissionBlocker) return this.blocked(entry);
    if (entry.sending) return this.inspect(input, signal);
    const { worker } = entry;
    if (target.mode === "new") {
      const program = z.object({ argv: z.array(z.string()).min(3) }).safeParse(
        await remoteCodexCall(machine, worker.root, "setup", worker.namespace, {
          profile,
          helper: (await readFile(this.deps.helper!)).toString("base64"),
          identity: {
            ...host,
            vaultId: input.vaultId,
            sessionId: worker.id,
            attempt: worker.namespace,
            secret: worker.secret,
          },
          options: { ...options, fast: options.fast ?? false },
        }),
      );
      if (!program.success) return this.info(entry, "not_sent", "remote_native_setup_unavailable");
      await this.deps.machines.launchProgram(
        { id: host.machineId, name: machine.binding.machine.name },
        worker.root,
        worker.id,
        { argv: program.data.argv, controlled: true },
        signal,
      );
    }
    let live: Awaited<ReturnType<RemoteTaskDispatch["bind"]>>;
    for (let attempt = 0; attempt < 10 && !live; attempt++) {
      signal.throwIfAborted();
      live = await this.bind(worker, machine, signal).catch(() => undefined);
      if (!live) await delay(300, undefined, { signal });
    }
    if (!live || live.state !== "live") return this.info(entry, "not_sent", "provider_generation_unavailable");
    if (target.mode === "existing" && !same(live.binding, target.binding))
      return this.info(entry, "not_sent", "binding_unverified");
    const { machineId: _engine, ...key } = entry.key;
    const execution = { ...key, sessionBinding: live.binding };
    signal.throwIfAborted();
    const reserved = await this.update((records) => {
      const original = records.find(({ key: current }) => current.dispatchId === input.dispatchId);
      if (
        !original ||
        original.sending ||
        original.admissionBlocker ||
        records.some((other) => other.worker.id === worker.id && other.sending && !other.finalDelivered)
      )
        return undefined;
      original.execution = execution;
      original.sending = true;
      return original;
    });
    if (!reserved) return this.info(entry, "busy", "input_owned");
    const blocked = signal.aborted ? undefined : (this.deps.finalAdmission?.(execution) ?? this.workspaceIssue(worker));
    if (signal.aborted || blocked) {
      // No submission was attempted. Release this exact reservation even though its caller is gone.
      const released = await this.update((records) => {
        const current = records.find(({ key }) => key.dispatchId === input.dispatchId);
        if (!current || !current.sending || current.finalDelivered || !same(current.execution, execution))
          return undefined;
        current.execution = null;
        current.sending = false;
        if (blocked) current.admissionBlocker = blocked;
        return current;
      });
      if (!released) throw errors.versionConflict("远端输入预留已变化");
      return released.admissionBlocker
        ? this.blocked(released)
        : this.info(released, "not_sent", "cancelled_before_submit");
    }
    await remoteCodexCall(machine, worker.root, "submit", worker.namespace, {
      pid: live.pid,
      data: { execution: inner(execution), input: input.input, resultMode: input.resultMode },
    }).catch(() => undefined);
    return this.inspect(input, signal);
  }

  private workspaceIssue(worker: Worker): string | undefined {
    try {
      const { machineId, coreId, root } = this.deps.spaces.remote(worker.spaceId, worker.spaceRevision);
      if (machineId === worker.host.machineId && coreId === worker.host.coreId && root === worker.root) return;
    } catch {
      // A removed or rebound space can no longer authorize this reservation.
    }
    return "远端执行工作区已变更，原派发尚未发送";
  }

  private async observed(entry: Entry, signal: AbortSignal, reports = false) {
    if (!entry.execution || !entry.sending) return undefined;
    const original = inner(entry.execution);
    const machine = await this.connect(entry.worker.host, signal);
    const originalTerminal = await this.deps.machines.terminal(entry.worker.id, signal);
    if (
      !originalTerminal.identity.controlled ||
      originalTerminal.identity.machineId !== entry.worker.host.machineId ||
      originalTerminal.identity.processGeneration !== entry.execution.sessionBinding.processGeneration
    )
      return undefined;
    const names = [
      "thread",
      runArtifact(original, "receipt", 2),
      runArtifact(original, "completed", 2),
      runArtifact(original, "stop-write", 2),
      "receipt",
      "completed",
      "stop-write",
    ];
    const data = await this.proof(entry.worker, machine, names, reports ? entry.key.dispatchId : undefined);
    const thread = CodexNativeThread.safeParse(data.get("thread"));
    if (
      !thread.success ||
      thread.data.attempt !== entry.worker.namespace ||
      thread.data.address !== original.sessionBinding.coreAddress ||
      thread.data.pid !== originalTerminal.identity.pid ||
      thread.data.threadId !== original.sessionBinding.nativeSessionId
    )
      return undefined;
    const proof = ProviderAcceptance.safeParse(data.get(runArtifact(original, "receipt", thread.data.protocol)));
    if (
      !proof.success ||
      !proof.data.nativeTurnId ||
      proof.data.inputSha256 !== entry.inputSha256 ||
      !same(proof.data.execution, original)
    )
      return undefined;
    return { machine, thread: thread.data, proof: { ...proof.data, execution: entry.execution }, data, original };
  }

  async inspect(input: DispatchLookup, request: AbortSignal): Promise<Response> {
    this.assertScope(input);
    const signal = AbortSignal.any([request, this.deps.signal]);
    signal.throwIfAborted();
    const entry = this.records().find(({ key }) => key.dispatchId === input.dispatchId);
    if (entry && !same(scope(input), entry.key)) throw errors.idempotencyMismatch();
    if (entry?.admissionBlocker) return this.blocked(entry);
    const current = entry && (await this.observed(entry, signal).catch(() => undefined));
    return current
      ? this.info(entry, "accepted", "provider_accepted", current.proof)
      : this.info(entry, entry && !entry.sending ? "not_sent" : "unknown", "remote_receipt_pending");
  }

  // The helper keeps signed evidence after the native question/turn closes.
  // Resolve the original worker, not the current terminal on a reused address.
  private async answerAccepted(entry: Entry, input: NativeAnswer, signal: AbortSignal): Promise<boolean> {
    const fingerprint = answerFingerprint({ ...input, execution: inner(input.execution) });
    const name = "answer-ack-" + fingerprint;
    try {
      const machine = await this.connect(entry.worker.host, signal);
      const evidence = await this.proof(entry.worker, machine, [name]);
      signal.throwIfAborted();
      const ack = answerAck.safeParse(evidence.get(name));
      return ack.success && ack.data.fingerprint === fingerprint;
    } catch {
      return false;
    }
  }

  async control(input: NativeAnswer | NativeStop, action: "answer" | "stop", send: boolean, request: AbortSignal) {
    const signal = AbortSignal.any([request, this.deps.signal]);
    signal.throwIfAborted();
    const entry = this.records().find(({ key }) => key.dispatchId === input.execution.dispatchId);
    if (
      !entry ||
      !entry.execution ||
      !same(entry.execution, input.execution) ||
      (send && (entry.finalDelivered || this.deps.files.readOnly))
    )
      return "stale" as const;
    const answerLookup = !send && action === "answer" && "replyId" in input ? input : undefined;
    if (answerLookup && (await this.answerAccepted(entry, answerLookup, signal))) return "accepted" as const;
    signal.throwIfAborted();
    if (entry.finalDelivered) return answerLookup ? ("unknown" as const) : ("stale" as const);
    const observed = await this.observed(entry, signal).catch(() => undefined);
    if (!observed) return "unknown" as const;
    let write = send;
    if (send && "stopId" in input) {
      const intent = await this.update((records) => {
        const current = records.find(({ key }) => key.dispatchId === input.execution.dispatchId);
        if (!current || current.finalDelivered || !same(current.execution, input.execution)) return "stale";
        if (current.stopId) return current.stopId === input.stopId ? "inspect" : "stale";
        current.stopId = input.stopId;
        return "send";
      });
      if (intent === "stale") return "stale" as const;
      write = intent === "send";
    }
    signal.throwIfAborted();
    if (write && action === "answer" && (!("replyId" in input) || !this.deps.finalAnswerAdmission?.(input)))
      return "stale" as const;
    const reply = remoteAnswer.safeParse(
      await remoteCodexCall(observed.machine, entry.worker.root, "submit", entry.worker.namespace, {
        pid: observed.thread.pid,
        data: { operation: `${action}.${write ? "submit" : "inspect"}`, ...input, execution: observed.original },
      }).catch(() => undefined),
    );
    if (!reply.success || !reply.data.response) return "unknown" as const;
    const response = codedReply.safeParse(JSON.parse(reply.data.response));
    if (
      !response.success ||
      !validRemoteSignature(
        entry.worker.secret,
        `${action}-response`,
        [reply.data.nonce, response.data.status],
        response.data.mac,
      )
    )
      return "unknown" as const;
    const status = (action === "answer" ? NativeAnswerStatus : NativeStopStatus).parse(response.data.status);
    if (answerLookup && status === "stale") {
      // The close notification may precede the consumption proof. A closed
      // question alone cannot determine the result of a previously sent answer.
      if (await this.answerAccepted(entry, answerLookup, signal)) return "accepted" as const;
      signal.throwIfAborted();
      return "unknown" as const;
    }
    return status;
  }

  async drain(api: HuhuApi, signal: AbortSignal) {
    if (this.draining || signal.aborted || this.deps.files.readOnly) return;
    this.draining = true;
    try {
      for (const entry of this.records()) {
        if (!entry.sending || entry.finalDelivered || !entry.execution) continue;
        try {
          signal.throwIfAborted();
          const observed = await this.observed(entry, signal, true);
          if (!observed) continue;
          const receipts: ExecutionReceipt[] = [];
          for (const [name, raw] of observed.data) {
            if (!name.startsWith("report-")) continue;
            const row = report.safeParse(raw);
            if (!row.success) continue;
            const { source, receipt } = row.data;
            if (
              name !== `report-${receipt.receiptId}` ||
              !same(observed.original, receipt.execution) ||
              source.kind !== receipt.kind ||
              source.threadId !== observed.thread.threadId ||
              source.turnId !== observed.proof.nativeTurnId
            )
              continue;
            receipts.push(ExecutionReceiptSchema.parse({ ...receipt, execution: entry.execution }));
          }
          const completion = CodexNativeCompletion.safeParse(
            observed.data.get(runArtifact(observed.original, "completed", observed.thread.protocol)),
          );
          if (
            completion.success &&
            completion.data.threadId === observed.thread.threadId &&
            completion.data.turnId === observed.proof.nativeTurnId &&
            !receipts.some(({ kind }) => kind === "result" || kind === "failed" || kind === "no_update")
          ) {
            const done = completion.data;
            const base = {
              version: 1 as const,
              receiptId: `codex-${launchHash(["remote-terminal", entry.execution, done.turnId])}`,
              execution: entry.execution,
            };
            if (done.status === "failed" || done.status === "interrupted") {
              const stop = z
                .object({ threadId: z.string(), turnId: z.string(), fingerprint: z.string() })
                .safeParse(observed.data.get(runArtifact(observed.original, "stop-write", observed.thread.protocol)));
              const stopped =
                done.status === "interrupted" &&
                entry.stopId &&
                stop.success &&
                stop.data.threadId === done.threadId &&
                stop.data.turnId === done.turnId &&
                stop.data.fingerprint === stopFingerprint({ execution: observed.original, stopId: entry.stopId });
              const code =
                done.status === "failed"
                  ? "codex_failed"
                  : stopped
                    ? nativeTerminalCodes.stopped
                    : nativeTerminalCodes.interrupted;
              receipts.push({
                ...base,
                kind: "failed",
                payload: { code, message: done.error?.message ?? "目标机原生执行已结束" },
              });
            } else if (done.withoutFinal === "allowed" && entry.resultMode === "allow_no_update")
              receipts.push({ ...base, kind: "no_update", payload: {} });
            else if (done.withoutFinal === "unconfirmed")
              receipts.push({
                ...base,
                kind: "failed",
                payload: { code: nativeTerminalCodes.unconfirmed, message: "目标机已结束，结果待核实" },
              });
          }
          for (const receipt of receipts) {
            const ack = await api.call("tasks.receipts.consume", receipt, { idempotencyKey: randomUUID(), signal });
            if (!validateExecutionReceiptAck(ack, "tasks_consumed", executionReceiptIdentity(receipt))) continue;
            if (receipt.kind === "result" || receipt.kind === "failed" || receipt.kind === "no_update") {
              await this.update((records) => {
                const current = records.find(({ key }) => key.dispatchId === entry.key.dispatchId);
                if (current && same(current.execution, entry.execution)) current.finalDelivered = true;
              });
            }
          }
        } catch {
          signal.throwIfAborted();
        }
      }
    } finally {
      this.draining = false;
    }
  }
}
