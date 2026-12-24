import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ExecutionBinding, ExecutionReceipt } from "@huhu/contracts";
import { executionReceiptIdentity } from "@huhu/contracts/execution-receipt/engine";
import { HerdrCore } from "@huhu/herdr-client";
import type { HuhuApi } from "@huhu/kernel";
import { VaultFiles } from "@huhu/vault";
import { expect, test, vi } from "vitest";
import { runArtifact } from "../src/engine/codex-dispatch.js";
import type { DispatchInput } from "../src/engine/dispatch-store.js";
import { HcMachines } from "../src/engine/hc-machines.js";
import { answerFingerprint } from "../src/engine/native-answer.js";
import { RemoteTaskDispatch } from "../src/engine/remote-task-dispatch.js";
import { remoteSignature } from "../src/engine/remote-native-transport.js";
import { SpaceStore } from "../src/engine/spaces.js";
import { startHcMachineCore } from "./fixtures/hc-machine-core.js";

const terminalId = (digit: number) => `hc-terminal-${String(digit).padStart(32, "0")}`;
const hex = (digit: string) => digit.repeat(64);
const workerArgs = ["/usr/bin/node", "/fixture/helper.cjs", "/fixture/launch.json"];
const profile = { home: "/home/user/approved-codex", command: "/opt/codex", binaryStamp: hex("a"), configStamp: null };
const hostId = "fixture-engine-core";

test("lost native reply reconciles on the stored host once and the verified worker accepts a second Task", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "huhu-remote-task-"));
  const helper = path.join(root, "helper.cjs");
  await writeFile(helper, "fixture local helper bytes");
  const workers = new Map<string, { host: string; secret: string; sessionId: string; threadId: string }>();
  const submissions: { host: string; execution: ExecutionBinding; input: string }[] = [];
  const answers: string[] = [];
  let originalAnswer: { namespace: string; fingerprint: string } | undefined;
  const answerProofReads: { host: string; namespace: string; names: string[] }[] = [];
  let questionClosed = false;
  let ack: "missing" | "wrong-fingerprint" | "invalid-signature" | "accepted" = "missing";
  const admit = vi.fn(() => false);
  const accepted = new Set<string>();
  const finished = new Set<string>();
  const fake = await startHcMachineCore(({ method, params }) => {
    if (method !== "machine.exec") return undefined;
    const host = String(params.on);
    const send = (value: unknown) => ({
      result: {
        code: 0,
        stdout: Buffer.from(JSON.stringify(value)).toString("base64"),
        stderr: "",
        truncated: false,
        timed_out: false,
      },
    });
    const argv = params.argv as string[];
    if (argv[0] === "/bin/sh")
      return {
        result: {
          code: 0,
          stdout: Buffer.from(`${argv[4]}\n`).toString("base64"),
          stderr: "",
          truncated: false,
          timed_out: false,
        },
      };
    const op = argv[3];
    const namespace = argv[4]!;
    const data = JSON.parse(Buffer.from(String(params.input), "base64").toString("utf8"));
    if (op === "probe") return send(host === "host-box" ? profile : null);
    if (op === "setup") {
      workers.set(namespace, {
        host,
        secret: data.identity.secret,
        sessionId: data.identity.sessionId,
        threadId: `native-${host}`,
      });
      return send({ argv: workerArgs });
    }
    const worker = workers.get(namespace);
    if (!worker || worker.host !== host) return { error: { kind: "unavailable", message: "wrong host" } };
    if (op === "submit") {
      if (data.data.operation?.startsWith("answer.")) {
        answers.push(data.data.operation);
        if (data.data.operation === "answer.submit")
          originalAnswer = { namespace, fingerprint: answerFingerprint(data.data) };
        if (questionClosed && data.data.operation === "answer.inspect") {
          const nonce = hex("f");
          const status = "stale";
          return send({
            authenticated: true,
            nonce,
            response: JSON.stringify({
              status,
              mac: remoteSignature(worker.secret, "answer-response", [nonce, status]),
            }),
          });
        }
        return { error: { kind: "unavailable", message: "fixture" } };
      }
      submissions.push({ host, ...data.data });
      return { error: { kind: "unavailable", message: "reply lost after native control write" } };
    }
    const names = (data.names ?? []) as string[];
    if (names.some((name) => name.startsWith("answer-ack-"))) answerProofReads.push({ host, namespace, names });
    const rows: { name: string; envelope: { mac: string; data: unknown } }[] = [];
    const put = (name: string, data: unknown) =>
      rows.push({ name, envelope: { data, mac: remoteSignature(worker.secret, name, data) } });
    put("thread", { attempt: namespace, threadId: worker.threadId, address: "t3", pid: 4303, protocol: 2 });
    if (originalAnswer?.namespace === namespace && ack !== "missing") {
      const name = "answer-ack-" + originalAnswer.fingerprint;
      put(name, { fingerprint: ack === "wrong-fingerprint" ? hex("e") : originalAnswer.fingerprint });
      if (ack === "invalid-signature") rows.at(-1)!.envelope.mac = hex("0");
    }
    for (const { execution, input } of submissions.filter(({ host: machine }) => machine === host)) {
      const dispatchId = execution.dispatchId;
      if (!accepted.has(dispatchId)) continue;
      const name = runArtifact(execution, "receipt", 2);
      const nativeTurnId = `turn-${dispatchId}`;
      put(name, {
        id: `proof-${dispatchId}`,
        execution,
        inputSha256: createHash("sha256").update(input).digest("hex"),
        nativeTurnId,
      });
      if (finished.has(dispatchId)) {
        const receiptId = `codex-${hex(dispatchId.endsWith("1") ? "b" : "c")}`;
        put(`report-${receiptId}`, {
          source: { kind: "result", threadId: worker.threadId, turnId: nativeTurnId },
          receipt: { version: 1, kind: "result", receiptId, execution, payload: { message: "通过原生通知完成" } },
        });
      }
    }
    return send(
      rows.filter(({ name }) => data.names?.includes(name) || (data.dispatchId && name.startsWith("report-"))),
    );
  });
  const base = { vaultId: "remote-vault", machineId: "engine-device" };
  const core = new HerdrCore({ bin: process.execPath, ...base, runtimeDir: root, borrowedEndpoint: fake.endpoint });
  const signal = new AbortController().signal;
  const spaces = new SpaceStore(path.join(root, ".huhu", "homecli", "spaces"), base.machineId, undefined, {
    vaultRoot: root,
  });
  const machines = new HcMachines(core, {
    vaultId: base.vaultId,
    deviceId: base.machineId,
    stateDir: path.join(root, "terminals"),
    signal,
    readOnly: false,
  });
  const open = (files = new VaultFiles(root)) =>
    new RemoteTaskDispatch({
      ...base,
      helper,
      spaces,
      core,
      machines,
      signal,
      files,
      finalAnswerAdmission: admit,
      finalAdmission: ({ taskId }) => (taskId === "task-revoked" ? "等待前置" : undefined),
    });
  try {
    await machines.add({ kind: "via", name: "box", command: "/fixture" }, terminalId(1), false);
    await machines.add({ kind: "via", name: "lab", command: "/fixture" }, terminalId(2), false);
    const box = spaces.saveRemote(
      { name: "box" },
      { machineId: "host-box", coreId: hostId, root: "/srv/app", os: "linux", arch: "x86_64" },
    );
    const lab = spaces.saveRemote(
      { name: "lab" },
      { machineId: "host-lab", coreId: hostId, root: "/srv/app", os: "linux", arch: "x86_64" },
    );
    // A live interactive terminal with the same bare HC address exists on the other machine.
    await machines.shell({ id: "host-lab", name: "lab" }, "/srv/app", terminalId(3));
    const port = open();
    const [target] = await port.targets({ ...base, spaceId: box.id }, signal);
    expect(target).toMatchObject({ mode: "new", available: true, host: { machineId: "host-box", coreId: hostId } });
    const denied = await port.targets({ ...base, spaceId: lab.id }, signal);
    expect(
      denied
        .filter((row) => row.mode === "new")
        .map(({ provider, available, reason }) => [provider, available, reason]),
    ).toEqual([
      ["codex", false, "remote_bridge_unverified"],
      ["claude", false, "remote_provider_unsupported"],
      ["pi", false, "remote_provider_unsupported"],
      ["agy", false, "remote_provider_unsupported"],
    ]);
    const first: DispatchInput = {
      ...base,
      taskId: "task-1",
      runId: "run-1",
      dispatchId: "dispatch-1",
      attempt: 1,
      eventIds: ["event-1"],
      inputSnapshotRef: "event-1",
      inputSnapshotHash: hex("d"),
      input: "原生输入一",
      target: {
        mode: "new",
        spaceId: box.id,
        spaceRevision: box.revision,
        provider: "codex",
        configurationId: target!.configurationId!,
        host: target!.host!,
      },
    };
    expect(await port.dispatch(first, signal)).toMatchObject({ status: "unknown", nativeWrite: "unknown" });
    expect(submissions).toHaveLength(1);
    const sessionId = submissions[0]!.execution.sessionBinding.sessionId;
    expect(machines.allowsInput(sessionId)).toBe(false);
    expect(machines.allowsInput(terminalId(3))).toBe(true);
    fake.machines.get("box")!.state = "unreachable";
    expect(await open().inspect(first, signal)).toMatchObject({ status: "unknown" });
    fake.machines.get("box")!.state = "connected";
    accepted.add(first.dispatchId);
    const recovered = await open().dispatch(first, signal);
    expect(recovered).toMatchObject({
      status: "accepted",
      execution: {
        sessionBinding: { machineId: "host-box", coreAddress: "box/t3", nativeSessionId: "native-host-box" },
      },
    });
    expect(submissions).toHaveLength(1);
    await expect(open().dispatch({ ...first, input: "另一项输入" }, signal)).rejects.toMatchObject({
      code: "IDEMPOTENCY_MISMATCH",
    });
    const fakeStop = {
      execution: {
        ...recovered.execution!,
        sessionBinding: { ...recovered.execution!.sessionBinding, machineId: "host-lab", coreAddress: "lab/t3" },
      },
      stopId: "wrong-host",
    };
    expect(await port.control(fakeStop, "stop", true, signal)).toBe("stale");
    const reply = {
      execution: recovered.execution!,
      requestId: "question",
      requestVersion: 1,
      nativeRequestId: "original",
      replyId: "reply",
      answer: "a",
    };
    expect(await port.control(reply, "answer", true, signal)).toBe("stale");
    expect(answers).toEqual([]);
    expect(await port.control(reply, "answer", false, signal)).toBe("unknown");
    expect(answers).toEqual(["answer.inspect"]);
    expect(admit).toHaveBeenCalledExactlyOnceWith(reply);
    admit.mockReturnValue(true);
    expect(await port.control(reply, "answer", true, signal)).toBe("unknown");
    expect(answers).toEqual(["answer.inspect", "answer.submit"]);
    questionClosed = true;
    // Native closure is not an acknowledgement. Only a matching signed
    // artifact from the original remote namespace proves consumption.
    expect(await open().control(reply, "answer", false, signal)).toBe("unknown");
    ack = "wrong-fingerprint";
    expect(await open().control(reply, "answer", false, signal)).toBe("unknown");
    ack = "invalid-signature";
    expect(await open().control(reply, "answer", false, signal)).toBe("unknown");
    ack = "accepted";
    const originalScope = originalAnswer!;
    originalAnswer = { ...originalScope, namespace: "other-namespace" };
    expect(await open().control(reply, "answer", false, signal)).toBe("unknown");
    originalAnswer = originalScope;
    const beforeProof = answers.length;
    expect(await open().control(reply, "answer", false, signal)).toBe("accepted");
    expect(answers).toHaveLength(beforeProof);
    expect(answers.filter((op) => op === "answer.submit")).toHaveLength(1);
    finished.add(first.dispatchId);
    const call = vi.fn<HuhuApi["call"]>(async (_capability, input) => ({
      stage: "tasks_consumed",
      receipt: executionReceiptIdentity(input as ExecutionReceipt),
    }));
    await port.drain({ call } as unknown as HuhuApi, signal);
    expect(call).toHaveBeenCalledTimes(1);
    expect(call.mock.calls[0]?.[1]).toMatchObject({ kind: "result", execution: recovered.execution });
    const terminal = vi.spyOn(machines, "terminal").mockRejectedValue(new Error("original terminal closed"));
    try {
      const readOnly = open(new VaultFiles(root, undefined, true));
      expect(await readOnly.control(reply, "answer", false, signal)).toBe("accepted");
      expect(answerProofReads.at(-1)).toEqual({
        host: "host-box",
        namespace: originalScope.namespace,
        names: ["answer-ack-" + originalScope.fingerprint],
      });
      expect(await readOnly.control({ ...reply, answer: "b" }, "answer", false, signal)).toBe("unknown");
      expect(await readOnly.control({ ...reply, requestVersion: 2 }, "answer", false, signal)).toBe("unknown");
      for (const binding of [{ machineId: "host-lab" }, { coreId: "other-core" }]) {
        const foreign = {
          ...reply,
          execution: { ...reply.execution, sessionBinding: { ...reply.execution.sessionBinding, ...binding } },
        };
        expect(await readOnly.control(foreign, "answer", false, signal)).toBe("stale");
      }
      expect(await readOnly.control(reply, "answer", true, signal)).toBe("stale");
      expect(terminal).not.toHaveBeenCalled();
      expect(answers).toHaveLength(beforeProof);
    } finally {
      terminal.mockRestore();
    }
    const reusable = (await open().targets({ ...base, spaceId: box.id }, signal)).find(
      ({ mode }) => mode === "existing",
    );
    expect(reusable).toMatchObject({ available: true, sessionId });
    const second: DispatchInput = {
      ...first,
      taskId: "task-2",
      runId: "run-2",
      dispatchId: "dispatch-2",
      input: "原生输入二",
      target: {
        mode: "existing",
        spaceId: box.id,
        spaceRevision: box.revision,
        binding: reusable!.binding!,
        host: reusable!.host!,
      },
    };
    const cancelled = new AbortController();
    const cancelledFiles = new VaultFiles(root);
    const commit = cancelledFiles.withCommit.bind(cancelledFiles);
    let writes = 0;
    vi.spyOn(cancelledFiles, "withCommit").mockImplementation(async (paths, write) => {
      const result = await commit(paths, write);
      if (++writes === 2) cancelled.abort();
      return result;
    });
    const aborted = { ...second, taskId: "task-cancelled", runId: "run-cancelled", dispatchId: "dispatch-cancelled" };
    expect(await open(cancelledFiles).dispatch(aborted, cancelled.signal)).toMatchObject({
      status: "not_sent",
      nativeWrite: "not_sent",
      ownerActive: false,
    });
    expect(await open().inspect(aborted, signal)).toMatchObject({ status: "not_sent", execution: null });
    expect(submissions).toHaveLength(1);
    const revoked = { ...second, taskId: "task-revoked", runId: "run-revoked", dispatchId: "dispatch-revoked" };
    expect(await open().dispatch(revoked, signal)).toMatchObject({
      status: "not_sent",
      reason: "task_admission_revoked",
      detail: "等待前置",
      nativeWrite: "not_sent",
      ownerActive: false,
    });
    expect(await open().inspect(revoked, signal)).toMatchObject({ status: "not_sent", execution: null });
    expect(submissions).toHaveLength(1);
    expect(await open().dispatch(second, signal)).toMatchObject({ status: "unknown" });
    accepted.add(second.dispatchId);
    expect(await open().inspect(second, signal)).toMatchObject({
      status: "accepted",
      execution: { sessionBinding: { sessionId } },
    });
    expect(submissions.map(({ host, input }) => [host, input])).toEqual([
      ["host-box", "原生输入一"],
      ["host-box", "原生输入二"],
    ]);
    finished.add(second.dispatchId);
    await port.drain({ call } as unknown as HuhuApi, signal);
    const reboundFiles = new VaultFiles(root);
    const commitBeforeRebind = reboundFiles.withCommit.bind(reboundFiles);
    let rebindWrites = 0;
    vi.spyOn(reboundFiles, "withCommit").mockImplementation(async (paths, write) => {
      const result = await commitBeforeRebind(paths, write);
      if (++rebindWrites === 2) {
        const rebound = spaces.saveRemote(
          { id: box.id, revision: box.revision, name: box.name },
          { machineId: "host-lab", coreId: hostId, root: "/srv/rebound", os: "linux", arch: "x86_64" },
        );
        expect(rebound).toMatchObject({
          id: box.id,
          revision: box.revision + 1,
          machineId: "host-lab",
          root: "/srv/rebound",
        });
      }
      return result;
    });
    const stale = { ...second, taskId: "task-rebound", runId: "run-rebound", dispatchId: "dispatch-rebound" };
    expect(await open(reboundFiles).dispatch(stale, signal)).toMatchObject({
      status: "not_sent",
      reason: "task_admission_revoked",
      detail: expect.stringContaining("工作区已变更"),
      nativeWrite: "not_sent",
      ownerActive: false,
    });
    const blocked = {
      status: "not_sent",
      reason: "task_admission_revoked",
      detail: expect.stringContaining("工作区已变更"),
      execution: null,
    };
    expect(await open().inspect(stale, signal)).toMatchObject(blocked);
    expect(await open().dispatch(stale, signal)).toMatchObject(blocked);
    expect(submissions).toHaveLength(2);
    expect(fake.calls.filter(({ method }) => method === "terminal.run").map(({ params }) => params.on)).toEqual([
      "host-lab",
      "host-box",
    ]);
  } finally {
    core.dispose();
    await fake.close();
    await rm(root, { recursive: true, force: true });
  }
});
