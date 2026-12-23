import { AGENT_CATALOG } from "../src/shared/catalog.js";
import { createHash } from "node:crypto";
import { EventEmitter } from "node:events";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { HerdrClient } from "@huhu/herdr-client";
import {
  CapabilityRegistry,
  Dispatcher,
  EventBus,
  GatewayAudit,
  IdempotencyStore,
  PERMISSION_TABLE,
  PluginManager,
  createHuhuContext,
  type VaultServices,
} from "@huhu/kernel";
import { Vault, machineId } from "@huhu/vault";
import { expect, test, vi } from "vitest";
import { PluginManifestSchema, type ExecutionBinding, type TaskFinalDispatchAdmission } from "@huhu/contracts";
import { agentToolDescriptors, apply } from "../src/engine/index.js";
import type { DispatchInput, DispatchLookup } from "../src/engine/dispatch-store.js";
import { HerdrCore } from "../src/engine/herdr-core.js";
import type { TerminalBridge } from "../src/engine/terminal-bridge.js";
import { SessionsService, type WaitingInfo } from "../src/engine/sessions.js";
import {
  createDispatchProviderFixture,
  createFixtureGate,
  readFixtureJson as read,
} from "./fixtures/dispatch-provider.js";
import { fixtureCoreCli, fixtureProcessRunning } from "./fixtures/core-cli.js";

const bin = process.env["HUHU_AGENT_LAUNCH_TEST_BIN"];
const caps = ["homecli.workspaces.targets", "homecli.runs.dispatch", "homecli.runs.inspect"];

class FixtureViewer extends EventEmitter {
  OPEN = 1;
  readyState = this.OPEN;
  bufferedAmount = 0;
  messages: string[] = [];
  send(message: string | Buffer) {
    if (typeof message === "string") this.messages.push(message);
  }
  close() {
    if (this.readyState !== this.OPEN) return;
    this.readyState = 3;
    this.emit("close");
  }
}

type Target = {
  mode: string;
  provider: string;
  available: boolean;
  reason: string | null;
  configurationId: string | null;
  sessionId?: string;
  binding: ExecutionBinding["sessionBinding"] | null;
};
type Result = {
  status: string;
  reason: string | null;
  acceptedAt: string | null;
  execution: ExecutionBinding | null;
  coreWrite: string;
  providerAcceptance: unknown;
  ownerActive: boolean;
};
test.skipIf(!bin)(
  "locked Core keeps durable task ownership and independent provider evidence",
  async () => {
    const sandbox = realpathSync(mkdtempSync(path.join(tmpdir(), "huhu-w61-")));
    let vault = await Vault.open(mkdirSync(path.join(sandbox, "vault"), { recursive: true })!, { create: true });
    const scope = { vaultId: vault.id, machineId: machineId() };
    const runtimeDir = path.join(vault.stateDir, "runtime", scope.machineId, "herdr");
    const core = new HerdrCore({ bin: bin!, ...scope, runtimeDir });
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      HC_SESSION: "huhu",
      HC_SOCKET: core.endpoint,
      XDG_STATE_HOME: path.join(runtimeDir, "state"),
      XDG_CONFIG_HOME: path.join(runtimeDir, "config"),
    };
    for (const key of ["HC_TERMINAL_ID", "HC_TERMINAL_SOCKET", "HC_SCOPE"]) delete env[key];
    const cli = fixtureCoreCli(bin!, env);
    const { adapter, controls, proofDir, script, readers, pidOf } = createDispatchProviderFixture(sandbox, cli);
    const permission = "test.agent.dispatch";
    const permissions = PERMISSION_TABLE as Record<string, readonly string[]>;
    const issued = new Map<string, DispatchLookup>();
    const finalAdmission: TaskFinalDispatchAdmission = ({ taskId, runId, dispatchId, attempt }) => {
      const intent = issued.get(dispatchId);
      return intent?.taskId === taskId && intent.runId === runId && intent.attempt === attempt
        ? undefined
        : "No matching fixture dispatch";
    };
    const openViewers: FixtureViewer[] = [];
    const fallbackCalls: string[] = [];
    const waitingChanges: string[] = [];
    let dispatcher: Dispatcher;
    let manager!: PluginManager;
    let refreshBridge!: () => void;
    let bridge: TerminalBridge | undefined;
    let dispose: (() => void) | undefined;
    let started = false;
    const engine = async (withAdapter: boolean) => {
      const registry = new CapabilityRegistry();
      registry.declareDescriptors("homecli", agentToolDescriptors);
      const events = new EventBus(() => vault.id);
      events.subscribe((event) => {
        if (event.type !== "entity.changed") return;
        const { kind, id } = event.payload as { kind: string; id: string };
        if (kind === "homecli-session") waitingChanges.push(id);
      });
      dispatcher = new Dispatcher({
        registry,
        audit: new GatewayAudit(),
        idempotency: new IdempotencyStore(),
        isPluginEnabled: (id) => manager.isEnabled(id),
        toolAccess: () => ({ state: "ready", revision: 0, choices: {} }),
        grantedPermissions: () => [permission],
        pluginOrigin: () => "builtin",
        log: (_level, message, extra) => console.error(message, extra),
      });
      const { root, facade, getService } = createHuhuContext({
        registry,
        events,
        vault: { files: vault.files, stateDir: vault.stateDir, vaultId: vault.id } as VaultServices,
        call: async (_caller, capability) => {
          fallbackCalls.push(capability);
          throw new Error("isolated fixture does not call other plugins");
        },
      });
      manager = new PluginManager(root, facade, events);
      manager.register({
        manifest: PluginManifestSchema.parse({
          id: "tasks",
          title: "tasks",
          description: "",
          version: "1.0.0",
          origin: "builtin",
          defaultEnabled: true,
        }),
        apply: (_ctx, api) => api.provide("taskFinalDispatchAdmission", finalAdmission),
      });
      expect(await manager.enable("tasks")).toBe("active");
      manager.register({
        manifest: PluginManifestSchema.parse({
          id: "homecli",
          title: "homecli",
          description: "",
          version: "1.0.0",
          origin: "builtin",
          defaultEnabled: true,
        }),
        apply: (ctx, api) => {
          apply(ctx, api, {
            herdrBin: bin!,
            history: { home: sandbox, env: {} },
            waitingBackoffMs: { min: 50, max: 200 },
            ...(withAdapter ? { dispatchProviders: { claude: adapter } } : {}),
          });
        },
      });
      dispose = () => manager.disposeAll();
      expect(await manager.enable("homecli")).toBe("active");
      refreshBridge = () => {
        bridge = getService<TerminalBridge>("terminalBridge:homecli")!;
      };
      refreshBridge();
    };
    const request = (
      name: string,
      input: unknown,
      caller: "plugin:tasks" | "plugin:automations" | "desktop" = "plugin:tasks",
      idempotencyKey = crypto.randomUUID(),
    ) => {
      const requestId = crypto.randomUUID();
      return dispatcher.call(caller, { capability: name, input, requestId, idempotencyKey });
    };
    async function call<T>(name: string, input: unknown, caller?: "desktop"): Promise<T> {
      const reply = await request(name, input, caller);
      if (!reply.ok) throw new Error(name + " " + JSON.stringify(reply.error));
      return reply.data as T;
    }
    const body = (dispatchId: string, exitWithoutProof = false) =>
      JSON.stringify({ kind: "fixture-task", dispatchId, text: "isolated input", exitWithoutProof });
    const recordFile = (id: string) =>
      path.join(
        vault.stateDir,
        "homecli",
        "dispatches",
        createHash("sha256").update(JSON.stringify(id)).digest("hex") + ".json",
      );
    const key = (dispatchId: string): DispatchLookup => ({
      ...scope,
      taskId: "task-" + dispatchId,
      runId: "run-" + dispatchId,
      attempt: 1,
      dispatchId,
    });
    const work = (dispatchId: string, target: DispatchInput["target"], exitWithoutProof = false): DispatchInput => {
      const intent = key(dispatchId);
      issued.set(dispatchId, intent);
      return {
        ...intent,
        target,
        eventIds: ["event-1", "event-2"],
        inputSnapshotRef: "snapshot-" + dispatchId,
        inputSnapshotHash: "a".repeat(64),
        input: body(dispatchId, exitWithoutProof),
      };
    };
    try {
      expect(cli("server", "status").status).toBe(5);
      started = true;
      permissions[permission] = caps;
      await engine(false);
      const [space] = await call<{ id: string; revision: number }[]>("homecli.workspaces.local.list", {}, "desktop");
      const listing = { ...scope, spaceId: space!.id };
      const disabled = await call<Target[]>("homecli.workspaces.targets", listing);
      expect(disabled.map(({ provider, mode }) => [provider, mode]).sort()).toEqual(
        AGENT_CATALOG.flatMap(({ id }) => [
          [id, "new"],
          [id, "resume"],
        ]).sort(),
      );
      expect(disabled.every((item) => !item.available && item.reason)).toBe(true);
      expect(await request("homecli.workspaces.targets", listing, "desktop")).toMatchObject({
        ok: false,
        error: { code: "PERMISSION_DENIED" },
      });
      expect(await request("homecli.workspaces.targets", listing, "plugin:automations")).toMatchObject({
        ok: false,
        error: { code: "PERMISSION_DENIED" },
      });
      expect(await request("homecli.workspaces.targets", { ...listing, vaultId: "foreign" })).toMatchObject({
        ok: false,
        error: { code: "PERMISSION_DENIED" },
      });
      delete permissions[permission];
      expect(await request("homecli.workspaces.targets", listing)).toMatchObject({
        ok: false,
        error: { code: "PERMISSION_DENIED" },
      });
      permissions[permission] = caps;
      await dispose?.();
      await engine(true);
      await call(
        "homecli.runtime.settings.update",
        {
          expectedRevision: 0,
          defaultAgent: "claude",
          waitingTasks: true,
          agents: {
            claude: { command: process.execPath, args: [script, proofDir] },
            codex: { enabled: false },
            pi: { enabled: false },
          },
        },
        "desktop",
      );
      const targets = await call<Target[]>("homecli.workspaces.targets", listing);
      expect(targets.find((target) => target.mode === "resume")).toMatchObject({
        available: false,
        reason: "native_resume_evidence_unavailable",
      });
      const configured = targets.find((target) => target.mode === "new" && target.provider === "claude");
      expect(configured).toMatchObject({ available: true, configurationId: expect.stringMatching(/^[a-f0-9]{64}$/) });
      expect(cli("server", "status").status).toBe(5);
      const target = {
        mode: "new",
        provider: "claude",
        configurationId: configured!.configurationId!,
        spaceId: space!.id,
        spaceRevision: space!.revision,
      } as const;
      const launchOnly = work("launch-only", target);
      const launchOnlyKey = crypto.randomUUID();
      controls.allowReady = false;
      expect(await request("homecli.runs.dispatch", launchOnly, "plugin:tasks", launchOnlyKey)).toMatchObject({
        ok: true,
        data: { status: "not_sent", reason: "provider_not_ready", coreWrite: "not_sent" },
      });
      const [launchOnlySession] = await call<{ id: string; terminalId: string }[]>(
        "homecli.sessions.list",
        {},
        "desktop",
      );
      const sessionFile = path.join(vault.stateDir, "homecli", "sessions", "hc", launchOnlySession!.id + ".json");
      const sessionBytes = readFileSync(sessionFile);
      const launchOnlyPid = pidOf(launchOnlySession!.terminalId);
      try {
        writeFileSync(sessionFile, '{"id":');
        controls.allowReady = true;
        expect(await request("homecli.runs.dispatch", launchOnly, "plugin:tasks", launchOnlyKey)).toMatchObject({
          ok: true,
          data: { status: "not_sent", reason: "launch_unverified", coreWrite: "not_sent" },
        });
        expect(JSON.parse(cli("ls", "--all").stdout).terminals).toHaveLength(1);
        expect(pidOf(launchOnlySession!.terminalId)).toBe(launchOnlyPid);
        expect(readers(launchOnlySession!.terminalId)).toEqual([]);
      } finally {
        writeFileSync(sessionFile, sessionBytes);
      }
      const first = work("first", target);
      controls.allowProof = false;
      const written = await call<Result>("homecli.runs.dispatch", first);
      expect(written).toMatchObject({
        status: "unknown",
        reason: "provider_acceptance_unconfirmed",
        acceptedAt: expect.any(String),
        coreWrite: "core_written",
        providerAcceptance: null,
        ownerActive: true,
      });
      const firstAddress = written.execution!.sessionBinding.coreAddress;
      expect(await call<Result>("homecli.runs.dispatch", first)).toMatchObject({
        acceptedAt: written.acceptedAt,
        execution: written.execution,
      });
      expect(await request("homecli.runs.dispatch", { ...first, eventIds: ["event-2", "event-1"] })).toMatchObject({
        ok: false,
        error: { code: "IDEMPOTENCY_MISMATCH" },
      });
      expect(await request("homecli.runs.dispatch", { ...first, input: body("changed") })).toMatchObject({
        ok: false,
        error: { code: "IDEMPOTENCY_MISMATCH" },
      });
      expect(await request("homecli.runs.dispatch", { ...first, vaultId: "foreign" })).toMatchObject({
        ok: false,
        error: { code: "PERMISSION_DENIED" },
      });
      expect(await request("homecli.runs.inspect", { ...key("first"), attempt: 2 })).toMatchObject({
        ok: false,
        error: { code: "IDEMPOTENCY_MISMATCH" },
      });
      controls.allowProof = true;
      expect(await call<Result>("homecli.runs.inspect", key("first"))).toMatchObject({
        status: "accepted",
        coreWrite: "core_written",
        providerAcceptance: { id: "first-received" },
      });
      expect(readers(firstAddress).map(({ dispatchId }) => dispatchId)).toEqual(["first"]);
      const firstSession = written.execution!.sessionBinding.sessionId;
      const currentWaiting = async () =>
        (await call<{ id: string; waiting?: WaitingInfo }[]>("homecli.sessions.list", {}, "desktop")).find(
          ({ id }) => id === firstSession,
        )?.waiting;
      const client = await core.ensure();
      const programStatus = (state: "blocked" | "working") =>
        client.call("terminal.send", {
          terminal: firstAddress,
          force: true,
          text: JSON.stringify({ kind: "fixture-program-status", state }),
        });
      const lookup = SessionsService.prototype.executionSession;
      let rejectedLookup = false;
      const unavailableOnce = vi
        .spyOn(SessionsService.prototype, "executionSession")
        .mockImplementation(async function (this: SessionsService, sessionId) {
          if (sessionId === firstSession && !rejectedLookup) {
            rejectedLookup = true;
            return null;
          }
          return lookup.call(this, sessionId);
        });
      try {
        await programStatus("blocked");
        await expect
          .poll(currentWaiting, { timeout: 15_000 })
          .toMatchObject({ active: true, n: 1, taskRun: { taskId: first.taskId, runId: first.runId } });
        expect(rejectedLookup).toBe(true);
      } finally {
        unavailableOnce.mockRestore();
      }
      await programStatus("working");
      await expect.poll(currentWaiting, { timeout: 15_000 }).toMatchObject({ active: false, n: 1 });
      expect(waitingChanges).toContain(firstSession);
      expect(fallbackCalls).toEqual([]);
      const firstRecord = readFileSync(recordFile("first"));
      try {
        rmSync(recordFile("first"));
        expect(await request("homecli.runs.dispatch", first)).toMatchObject({
          ok: false,
          error: { code: "RUN_UNKNOWN", details: { reason: "dispatch_receipt_unavailable" } },
        });
        const alreadyOwned = {
          mode: "existing",
          spaceId: space!.id,
          binding: written.execution!.sessionBinding,
        } as const;
        expect(await call<Result>("homecli.runs.dispatch", work("during-loss", alreadyOwned))).toMatchObject({
          status: "busy",
          coreWrite: "not_sent",
        });
        expect(readers(firstAddress).map(({ dispatchId }) => dispatchId)).toEqual(["first"]);
      } finally {
        writeFileSync(recordFile("first"), firstRecord);
      }

      const lost = work("lost", target);
      controls.allowProof = false;
      const originalCall = HerdrClient.prototype.call;
      const fault = vi.spyOn(HerdrClient.prototype, "call").mockImplementation(async function <T>(
        this: HerdrClient,
        method: string,
        params?: unknown,
      ): Promise<T> {
        const result = (await originalCall.call(this, method, params)) as T;
        if (method === "terminal.send" && (params as { text?: string }).text === lost.input) {
          this.close();
          throw new Error("isolated writer discarded the reply");
        }
        return result;
      });
      let lostReceipt: Result;
      try {
        lostReceipt = await call<Result>("homecli.runs.dispatch", lost);
        expect(lostReceipt).toMatchObject({
          status: "unknown",
          coreWrite: "unknown",
          providerAcceptance: null,
          ownerActive: true,
        });
      } finally {
        fault.mockRestore();
      }
      await dispose?.();
      dispose = undefined;
      const rootPath = vault.root;
      await vault.close();
      // Simulate an abrupt Engine exit after the committed sending state and before saving the result.
      writeFileSync(recordFile("lost"), JSON.stringify({ ...read<object>(recordFile("lost")), write: "sending" }));
      vault = await Vault.open(rootPath);
      await engine(true);
      controls.allowProof = true;
      const recovered = await call<Result>("homecli.runs.dispatch", lost);
      expect(recovered).toMatchObject({
        status: "accepted",
        coreWrite: "unknown",
        providerAcceptance: { id: "lost-received" },
        execution: lostReceipt.execution,
      });
      expect(readers(recovered.execution!.sessionBinding.coreAddress).map(({ dispatchId }) => dispatchId)).toEqual([
        "lost",
      ]);

      const manualSession = await call<{ id: string }>(
        "homecli.sessions.launch",
        { spaceId: space!.id, spaceRevision: space!.revision, provider: "claude", requestId: "isolated-manual" },
        "desktop",
      );
      const existingOptions = await call<Target[]>("homecli.workspaces.targets", listing);
      const existing = existingOptions.find((item) => item.binding?.sessionId === manualSession.id);
      expect(existing).toMatchObject({ available: true, mode: "existing" });
      const selected = { mode: "existing", spaceId: space!.id, binding: existing!.binding! } as const;
      const direct = new FixtureViewer();
      openViewers.push(direct);
      expect(await bridge!(manualSession.id, direct as never, { cols: 80, rows: 24, observe: false })).toBe(true);
      expect(await call<Result>("homecli.runs.dispatch", work("competing-a", selected))).toMatchObject({
        status: "busy",
        coreWrite: "not_sent",
      });
      direct.close();
      const outcomes = await Promise.all(
        ["competing-a", "competing-b"].map((id) => call<Result>("homecli.runs.dispatch", work(id, selected))),
      );
      expect(outcomes.map((outcome) => outcome.status).sort()).toEqual(["accepted", "busy"]);
      const winner = outcomes.find((outcome) => outcome.status === "accepted")!;
      const observer = new FixtureViewer();
      openViewers.push(observer);
      await bridge!(manualSession.id, observer as never, { cols: 80, rows: 24, observe: false });
      expect(observer.messages).toContain(JSON.stringify({ type: "mode", mode: "observe" }));
      observer.emit("message", Buffer.from(body("unowned") + "\r"), true);
      await call(
        "homecli.workspaces.review.comment.add",
        { sessionId: manualSession.id, path: "synthetic.md", side: "new", line: 1, text: "isolated review" },
        "desktop",
      );
      expect(await request("homecli.workspaces.review.send", { sessionId: manualSession.id }, "desktop")).toMatchObject(
        { ok: false, error: { code: "INVALID_INPUT" } },
      );
      expect(await request("homecli.sessions.kill", { id: manualSession.id }, "desktop")).toMatchObject({
        ok: false,
        error: { code: "INVALID_INPUT" },
      });
      expect(readers(selected.binding.coreAddress).map(({ dispatchId }) => dispatchId)).toEqual([
        winner.execution!.dispatchId,
      ]);

      const stale = { ...selected, binding: { ...selected.binding, processGeneration: "different-generation" } };
      expect(await request("homecli.runs.dispatch", work("stale", stale))).toMatchObject({
        ok: false,
        error: { code: "VERSION_CONFLICT", details: { reason: "binding_changed" } },
      });
      const changedAddress = { ...selected, binding: { ...selected.binding, coreAddress: firstAddress } };
      expect(await request("homecli.runs.dispatch", work("address", changedAddress))).toMatchObject({
        ok: false,
        error: { code: "VERSION_CONFLICT", details: { reason: "binding_changed" } },
      });
      expect(cli("label", selected.binding.coreAddress, "huhu.launch.generation=changed-in-isolated-core").status).toBe(
        0,
      );
      expect(await call<Result>("homecli.runs.inspect", key(winner.execution!.dispatchId))).toMatchObject({
        status: "unknown",
        reason: "binding_changed",
        ownerActive: true,
      });
      expect(await call<Result>("homecli.runs.dispatch", work("after-generation-change", selected))).toMatchObject({
        status: "not_sent",
        reason: "binding_unverified",
      });
      expect(readers(selected.binding.coreAddress)).toHaveLength(1);

      const exits = work("zeroExit", target, true);
      const exited = await call<Result>("homecli.runs.dispatch", exits);
      const exitAddress = exited.execution!.sessionBinding.coreAddress;
      const wait = cli("wait", exitAddress, "--timeout", "10", "--json");
      expect(wait.status).toBe(0);
      expect(JSON.parse(wait.stdout)).toMatchObject({ ended: true, exit_code: 0 });
      expect(await call<Result>("homecli.runs.inspect", key("zeroExit"))).toMatchObject({
        status: "unknown",
        coreWrite: "core_written",
        providerAcceptance: null,
        ownerActive: false,
      });
      expect(readers(exitAddress)).toHaveLength(1);
      const endedTarget = (
        await call<Target[]>("homecli.workspaces.targets", { ...scope, spaceId: target.spaceId })
      ).find(({ sessionId }) => sessionId === exited.execution!.sessionBinding.sessionId);
      expect(endedTarget).toMatchObject({ available: false, reason: "session_ended" });
      const unverifiedTarget = (
        await call<Target[]>("homecli.workspaces.targets", { ...scope, spaceId: target.spaceId })
      ).find(({ sessionId }) => sessionId === manualSession.id);
      expect(unverifiedTarget).toMatchObject({ available: false, reason: "binding_unverified" });

      const gated = work("disabled-during-ready", target);
      const readiness = createFixtureGate();
      const transportKey = crypto.randomUUID();
      controls.blockReady = readiness.wait;
      const pending = request("homecli.runs.dispatch", gated, "plugin:tasks", transportKey);
      try {
        expect(await Promise.race([readiness.entered.then(() => "paused"), pending.then(() => "finished")])).toBe(
          "paused",
        );
        await manager.disable("homecli");
        expect(await request("homecli.runs.dispatch", gated)).toMatchObject({
          ok: false,
          error: { code: "PLUGIN_DISABLED" },
        });
      } finally {
        readiness.resume();
      }
      const disabledReply = await pending;
      const inputCount = (dispatchId: string) =>
        readdirSync(proofDir)
          .filter((file) => file.endsWith(".jsonl"))
          .flatMap((file) => readers(file.slice(0, -6)))
          .filter((line) => line.dispatchId === dispatchId).length;
      console.info(
        JSON.stringify({
          phase: "disabled-during-ready",
          disabledReply,
          inputCount: inputCount(gated.dispatchId),
          cancelled: controls.readySignal?.aborted,
          endpoint: core.endpoint,
        }),
      );
      expect(inputCount(gated.dispatchId)).toBe(0);
      expect(controls.readySignal?.aborted).toBe(true);
      expect(disabledReply).toMatchObject({ ok: false, error: { code: "PLUGIN_DISABLED", retryable: true } });
      expect(read(recordFile(gated.dispatchId))).toMatchObject({
        write: "not_sent",
        execution: null,
        ownerActive: false,
      });
      expect(await manager.enable("homecli")).toBe("active");
      refreshBridge();
      expect(await request("homecli.runs.dispatch", gated, "plugin:tasks", transportKey)).toMatchObject({
        ok: true,
        data: { status: "accepted" },
      });
      expect(inputCount(gated.dispatchId)).toBe(1);

      const manual = await call<{ id: string; terminalId: string }>(
        "homecli.sessions.launch",
        { spaceId: space!.id, spaceRevision: space!.revision, provider: "claude", requestId: "lifecycle-manual" },
        "desktop",
      );
      const current = (await call<Target[]>("homecli.workspaces.targets", listing)).find(
        (item) => item.binding?.sessionId === manual.id,
      );
      expect(current?.binding).toBeTruthy();
      const oldBridge = bridge!;
      const existingTarget = { mode: "existing", spaceId: space!.id, binding: current!.binding! } as const;
      const checking = work("disabled-during-final-check", existingTarget);
      const finalCheck = createFixtureGate();
      let checkNextList = false;
      controls.afterReady = () => {
        checkNextList = true;
      };
      const delayedList = vi.spyOn(HerdrClient.prototype, "call").mockImplementation(async function <T>(
        this: HerdrClient,
        method: string,
        params?: unknown,
      ): Promise<T> {
        const reply = (await originalCall.call(this, method, params)) as T;
        if (method === "terminal.list" && checkNextList) {
          checkNextList = false;
          await finalCheck.wait();
        }
        return reply;
      });
      const checkingOperation = request("homecli.runs.dispatch", checking);
      const oldViewer = new FixtureViewer();
      openViewers.push(oldViewer);
      try {
        expect(
          await Promise.race([finalCheck.entered.then(() => "paused"), checkingOperation.then(() => "finished")]),
        ).toBe("paused");
        expect(read(recordFile(checking.dispatchId))).toMatchObject({ write: "not_sent", ownerActive: false });
        expect(await oldBridge(manual.id, oldViewer as never, { cols: 80, rows: 24, observe: false })).toBe(true);
        expect(oldViewer.messages).not.toContain(JSON.stringify({ type: "mode", mode: "observe" }));
        await manager.disable("homecli");
        expect(oldViewer.readyState).toBe(3);
        expect(await manager.enable("homecli")).toBe("active");
        refreshBridge();
        expect(await oldBridge(manual.id, new FixtureViewer() as never, { cols: 80, rows: 24, observe: false })).toBe(
          false,
        );
      } finally {
        finalCheck.resume();
        delayedList.mockRestore();
      }
      expect(await checkingOperation).toMatchObject({ ok: false, error: { code: "PLUGIN_DISABLED" } });
      expect(inputCount(checking.dispatchId)).toBe(0);
      expect(read(recordFile(checking.dispatchId))).toMatchObject({ write: "not_sent", ownerActive: false });
      console.info(
        JSON.stringify({
          phase: "disabled-during-final-check",
          inputCount: inputCount(checking.dispatchId),
          oldViewerClosed: oldViewer.readyState === 3,
        }),
      );

      const crossed = work("disabled-after-send", existingTarget);
      const lateSend = createFixtureGate();
      const delayedSend = vi.spyOn(HerdrClient.prototype, "call").mockImplementation(async function <T>(
        this: HerdrClient,
        method: string,
        params?: unknown,
      ): Promise<T> {
        const reply = (await originalCall.call(this, method, params)) as T;
        if (method === "terminal.send" && (params as { text?: string }).text === crossed.input) {
          await lateSend.wait();
          throw new Error("discarded Core send reply after the scope switch");
        }
        return reply;
      });
      controls.allowProof = false;
      const crossing = request("homecli.runs.dispatch", crossed);
      try {
        expect(await Promise.race([lateSend.entered.then(() => "paused"), crossing.then(() => "finished")])).toBe(
          "paused",
        );
        expect(read(recordFile(crossed.dispatchId))).toMatchObject({ write: "sending", ownerActive: true });
        await manager.disable("homecli");
        expect(await manager.enable("homecli")).toBe("active");
        refreshBridge();
        expect(await call<Result>("homecli.runs.dispatch", crossed)).toMatchObject({
          status: "unknown",
          coreWrite: "unknown",
          ownerActive: true,
        });
        expect(
          await call<Result>("homecli.runs.dispatch", work("during-switch-competing", existingTarget)),
        ).toMatchObject({ status: "busy", coreWrite: "not_sent" });
        const switchedViewer = new FixtureViewer();
        openViewers.push(switchedViewer);
        expect(await bridge!(manual.id, switchedViewer as never, { cols: 80, rows: 24, observe: false })).toBe(true);
        expect(switchedViewer.messages).toContain(JSON.stringify({ type: "mode", mode: "observe" }));
        await call(
          "homecli.workspaces.review.comment.add",
          { sessionId: manual.id, path: "synthetic.md", side: "new", line: 1, text: "switch review" },
          "desktop",
        );
        expect(await request("homecli.workspaces.review.send", { sessionId: manual.id }, "desktop")).toMatchObject({
          ok: false,
          error: { code: "INVALID_INPUT" },
        });
        controls.allowProof = true;
        expect(await call<Result>("homecli.runs.inspect", key(crossed.dispatchId))).toMatchObject({
          status: "accepted",
          coreWrite: "unknown",
          providerAcceptance: { id: crossed.dispatchId + "-received" },
        });
      } finally {
        lateSend.resume();
        delayedSend.mockRestore();
      }
      expect(await crossing).toMatchObject({
        ok: false,
        error: { code: "RUN_UNKNOWN", details: { reason: "dispatch_scope_ended_after_send" } },
      });
      const finalReceipt = await call<Result>("homecli.runs.dispatch", crossed);
      expect(finalReceipt).toMatchObject({
        status: "accepted",
        coreWrite: "unknown",
        providerAcceptance: { id: crossed.dispatchId + "-received" },
        execution: { sessionBinding: existingTarget.binding },
      });
      expect(readers(manual.terminalId).map(({ dispatchId }) => dispatchId)).toEqual([crossed.dispatchId]);
      console.info(
        JSON.stringify({
          phase: "disabled-after-send",
          coreWrite: finalReceipt.coreWrite,
          providerReceipt: finalReceipt.providerAcceptance,
          inputCount: inputCount(crossed.dispatchId),
          competingInputCount: inputCount("during-switch-competing"),
        }),
      );

      const records = path.join(vault.stateDir, "homecli", "dispatches");
      for (const file of readdirSync(records))
        expect(readFileSync(path.join(records, file), "utf8")).not.toContain("isolated input");
      const coreInfo = JSON.parse(cli("server", "status").stdout) as { core: { id: string }; version: string };
      expect(coreInfo.version).toBe("0.1.19");
      expect(coreInfo.core.id).not.toBe("346bd5608735e3fcb27f9d01f5c8008e");
      console.info(
        JSON.stringify({
          core: coreInfo,
          endpoint: core.endpoint,
          first: written.execution,
          recovered: recovered.execution,
          winner: winner.execution,
          exitAddress,
        }),
      );
    } finally {
      for (const viewer of openViewers) viewer.close();
      await dispose?.();
      delete permissions[permission];
      try {
        const status = started ? cli("server", "status") : undefined;
        if (status?.status === 0) {
          const { pid, holders } = JSON.parse(status.stdout) as { pid: number; holders: { pid: number }[] };
          const providerPids = readdirSync(proofDir)
            .filter((file) => file.endsWith(".ready.json"))
            .flatMap((file) => read<{ pid: number }>(path.join(proofDir, file))?.pid ?? []);
          const pids = [pid, ...holders.map((holder) => holder.pid), ...providerPids];
          expect(cli("server", "stop").status).toBe(0);
          const stopped = cli("server", "status").status;
          const livePids = () => pids.filter(fixtureProcessRunning);
          await expect.poll(livePids, { timeout: 5_000 }).toEqual([]);
          console.info(
            JSON.stringify({
              endpoint: core.endpoint,
              stopped,
              corePid: pid,
              holderPids: holders.map((holder) => holder.pid),
              providerPids,
              livePids: livePids(),
            }),
          );
          expect(stopped).toBe(5);
        }
      } finally {
        await vault.close();
        if (path.dirname(sandbox) === realpathSync(tmpdir()) && path.basename(sandbox).startsWith("huhu-w61-"))
          rmSync(sandbox, { recursive: true, force: true, maxRetries: 4, retryDelay: 150 });
      }
    }
  },
  60_000,
);
