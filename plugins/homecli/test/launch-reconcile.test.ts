import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { HuhuError } from "@huhu/contracts";
import { HerdrError, type HerdrClient } from "@huhu/herdr-client";
import { afterEach, expect, test, vi } from "vitest";
import { SessionsService, type LaunchInput, type SessionsDeps } from "../src/engine/sessions.js";
import { CodexDispatch, resolveCodexOptions, supportsCodexVersion } from "../src/engine/codex-dispatch.js";
import { registerControlledProviders } from "../src/engine/controlled-provider.js";
import { emptyAgentSettings } from "../src/shared/index.js";
import { SpaceStore } from "../src/engine/spaces.js";
import { WorkspaceLayoutService } from "../src/engine/workspace-layout.js";

const scratch: string[] = [];
afterEach(() => {
  for (const dir of scratch.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function fixture() {
  const root = realpathSync(mkdtempSync(path.join(os.tmpdir(), "h80-reconcile-")));
  scratch.push(root);
  const dir = path.join(root, "sessions");
  mkdirSync(dir);
  const cwd = path.join(root, "合成 工作区");
  mkdirSync(cwd);
  const spaces = new SpaceStore(path.join(root, "spaces"), "machine-1");
  const space = spaces.save({ name: "Workspace", root: cwd });
  const target = {
    spaceId: space.id,
    spaceRevision: space.revision,
    cwd,
    provider: "claude",
    requestId: "request-v1",
    prompt: "two words",
  } satisfies LaunchInput;
  const params = { cwd, argv: ["synthetic.cmd", "two words"], labels: {} as Record<string, string> };
  const terminal = {
    ...params,
    address: "t1",
    created_ms: 101,
    pid: 123 as number | null,
    state: "live" as string | undefined,
    reason: null as string | null,
    finished_ms: null as number | null,
    exit_code: null as number | null,
  };
  const terminals: (typeof terminal)[] = [];
  const fake = {
    tries: 0,
    fail: null as "before-send" | "rejected" | "lost" | "spawn-timeout" | null,
    listFails: false,
    coreId: "core-id",
    generation: 1,
    args: ["two words"],
    templates: [{ name: "reviewer" }],
    conflict: null as Record<string, unknown> | null,
  };
  let document = { version: 0, value: null as unknown };
  const client = {
    call: async (method: string, input?: typeof params & { value?: unknown }) => {
      if (method === "hello") return { core: { id: fake.coreId }, generation: fake.generation };
      if (method === "templates.list") return { templates: fake.templates };
      if (method === "doc.get") return document;
      if (method === "doc.set") {
        if (fake.conflict) {
          document = { version: document.version + 1, value: fake.conflict };
          fake.conflict = null;
          throw new HerdrError({ code: -32000, data: { kind: "conflict" }, message: "layout changed" });
        }
        document = { version: document.version + 1, value: input?.value };
        return { version: document.version };
      }
      if (method === "terminal.list") {
        if (fake.listFails) throw new Error("list unavailable");
        return { terminals }; // Deliberately ignores server-side filters so the caller must check identity.
      }
      if (method === "terminal.run") {
        fake.tries++;
        if (fake.fail === "rejected")
          throw new HerdrError({ code: -32602, data: { kind: "invalid_params" }, message: "invalid params" });
        if (fake.fail === "spawn-timeout")
          throw new HerdrError({ code: -32000, data: { kind: "spawn_failed" }, message: "the holder did not answer" });
        const result = {
          ...terminal,
          ...input,
          address: `t${terminals.length + 1}`,
          ...(input?.argv?.[0] === "reviewer" && { argv: ["/bin/sh", "-c", "fixture agent"] }),
        };
        terminals.push(result);
        if (fake.fail === "lost") throw new Error("run reply lost");
        return result;
      }
      throw new Error(method);
    },
  } as unknown as HerdrClient;
  const deps: SessionsDeps = {
    dir,
    spaces,
    vaultId: "vault-current",
    core: async () => {
      if (fake.fail === "before-send") throw new HuhuError("HERDR_UNAVAILABLE", "not connected");
      return client;
    },
    peekCore: async () => client,
    resolve: async () => ({ command: "synthetic.cmd", argv: fake.args, env: {}, warnings: [] }),
    now: () => new Date("2026-11-20T00:00:00Z"),
  };
  const reopen = (over: Partial<SessionsDeps> = {}) => new SessionsService({ ...deps, ...over });
  const layout = () =>
    new WorkspaceLayoutService({
      documentName: "fixture",
      spaces,
      sessions: reopen(),
      core: deps.core,
      readOnly: false,
      signal: new AbortController().signal,
    });
  return { dir, target, terminal, terminals, fake, reopen, spaces, layout };
}

test.each([
  ["codex-cli 0.169.99", false],
  ["codex-cli 0.170.0", true],
  ["codex-cli 0.178.0\r\n", true],
  ["codex-cli 1.0.0", true],
  ["codex-cli 0.178.0-beta", false],
  ["other 0.178.0", false],
] as const)("受控新建的最低版本 %s", (version, supported) => {
  expect(supportsCodexVersion(version)).toBe(supported);
});

test("按最新检测结果发现可执行文件，仅在受控根下创建私有目录，显式配置优先", async () => {
  const { dir } = fixture();
  try {
    for (const key of ["BIN", "HELPER", "HOME"]) vi.stubEnv("HUHU_CODEX_DISPATCH_" + key, undefined);
    let command: string | undefined;
    const options = resolveCodexOptions({ root: dir }, () => command);
    const codex = new CodexDispatch(options, emptyAgentSettings);
    await expect(codex.prepare({})).rejects.toMatchObject({ details: { reason: "provider_not_installed" } });
    command = process.execPath;
    expect(options.binary).toBe(command);
    expect(path.basename(options.helper!)).toBe("codex-dispatch-helper.cjs");
    expect(codex.historyProfile).toBe(realpathSync(path.join(dir, "codex-home")));
    await expect(codex.prepare({})).rejects.toMatchObject({ details: { reason: "provider_version_unsupported" } });
    vi.stubEnv("HUHU_CODEX_DISPATCH_BIN", "explicit-bin");
    vi.stubEnv("HUHU_CODEX_DISPATCH_HELPER", "explicit-helper");
    vi.stubEnv("HUHU_CODEX_DISPATCH_HOME", dir);
    expect(resolveCodexOptions({ root: dir }, () => command)).toMatchObject({
      binary: "explicit-bin",
      helper: "explicit-helper",
      home: dir,
      privateHome: false,
    });
  } finally {
    vi.unstubAllEnvs();
  }
});

test("多个受控驱动按提供者路由，投影冲突与重复请求只放置一个标签", async () => {
  const { dir, target, reopen, layout, fake, terminals } = fixture();
  const codex = new CodexDispatch({ root: dir }, emptyAgentSettings);
  const other = new CodexDispatch({ root: dir }, emptyAgentSettings);
  Object.defineProperties(other, { provider: { value: "pi" }, adapterId: { value: "fixture-pi" } });
  const drivers = registerControlledProviders([codex, other]);
  expect(drivers.get("pi")).toBe(other);
  expect(() => registerControlledProviders([codex, codex])).toThrow(/重复/);
  const start = vi.spyOn(other, "start").mockReturnValue([process.execPath, "fixture-helper"]);
  vi.spyOn(other, "prepare").mockResolvedValue({
    node: process.execPath,
    helper: "fixture-helper",
    command: "fixture-pi",
    args: [],
    home: dir,
    fast: false,
    binaryStamp: "binary",
    helperStamp: "helper",
    configStamp: null,
    nativeChoiceBridge: false,
  });
  const request = {
    ...target,
    provider: "pi" as const,
    controlled: "pi" as const,
    prompt: undefined,
    requestId: "dispatch-" + "a".repeat(64),
  };
  const session = await reopen({ drivers }).launch(request);
  const view = layout();
  const signal = new AbortController().signal;
  fake.conflict = { format: 1, spaces: { [target.spaceId]: { tabs: [] } }, revisions: { [target.spaceId]: 1 } };
  const place = () => view.projectControlled(target.spaceId, session.id, request.requestId, signal);
  await Promise.all([place(), place()]);
  expect((await view.read(target.spaceId)).layout.tabs).toMatchObject([
    { id: "tab-" + request.requestId, pane: { sessionId: session.id } },
  ]);
  expect(start).toHaveBeenCalledTimes(1);
  expect(terminals).toHaveLength(1);
});

test("workspace receipts preserve the real checkout across concurrent launch, layout conflict and retry", async () => {
  const { target, fake, layout, terminals } = fixture();
  const checkoutRoot = path.join(path.dirname(target.cwd), "linked review");
  const git = (...args: string[]) =>
    execFileSync("git", ["-C", target.cwd, ...args], {
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" },
    });
  git("init", "-b", "main");
  git(
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=fixture@example.invalid",
    "commit",
    "--allow-empty",
    "-m",
    "initial",
  );
  git("worktree", "add", "-b", "review", checkoutRoot);
  const view = layout();
  const placement = { kind: "tab" } as const;
  const signal = new AbortController().signal;
  const shell = await view.launch({ ...target, provider: "shell", prompt: undefined }, placement, 0, signal);
  expect(shell.receipt).toMatchObject({
    address: "t1",
    machineId: "machine-1",
    coreId: "core-id",
    spaceId: target.spaceId,
    checkoutRoot: target.cwd,
  });
  const input = { ...target, cwd: undefined, checkoutRoot, requestId: "linked-review", name: "Review" };
  fake.conflict = {
    format: 1,
    spaces: { [target.spaceId]: shell.workspace.layout },
    revisions: { [target.spaceId]: 2 },
  };
  const [failedLayout, replay] = await Promise.all([
    view.launch(input, placement, 1, signal),
    view.launch(input, placement, 1, signal),
  ]);
  expect(replay).toEqual(failedLayout);
  expect(replay.placement).toBeNull();
  expect(replay.receipt).toMatchObject({
    address: "t2",
    machineId: "machine-1",
    coreId: "core-id",
    spaceId: target.spaceId,
    checkoutRoot,
  });
  expect(replay.receipt.processGeneration).not.toBe(shell.receipt.processGeneration);
  git("worktree", "remove", checkoutRoot);
  expect(await layout().launch(input, placement, 1, signal)).toEqual(replay);
  expect(terminals).toHaveLength(2);
});

test("the original template receipt survives response loss and expansion by Core", async () => {
  const { target, fake, layout, terminals } = fixture();
  const input = { ...target, provider: "shell" as const, prompt: undefined, template: "reviewer" };
  const placement = { kind: "tab" } as const;
  const signal = new AbortController().signal;
  await expect(
    layout().launch({ ...input, template: "absent", requestId: "missing-template" }, placement, 0, signal),
  ).rejects.toMatchObject({ code: "NOT_FOUND" });
  expect(fake.tries).toBe(0);
  fake.fail = "lost";
  fake.listFails = true;
  await expect(layout().launch(input, placement, 0, signal)).rejects.toMatchObject({ code: "RUN_UNKNOWN" });
  expect(fake.tries).toBe(1);
  fake.listFails = false;
  fake.templates = [];
  const result = await layout().launch(input, placement, 0, signal);
  expect(result).toMatchObject({
    receipt: { address: "t1", checkoutRoot: target.cwd, spaceId: target.spaceId },
    placement: expect.any(Object),
  });
  expect(await layout().launch(input, placement, 0, signal)).toEqual(result);
  expect(terminals).toHaveLength(1);
});

test("same intent dedupes across reopens, while target, cwd, provider and resolved argv changes conflict", async () => {
  const { dir, fake, reopen, spaces, target, terminals } = fixture();
  const original = await reopen().launch(target);
  expect(await reopen().launch({ ...target, cwd: path.toNamespacedPath(target.cwd) })).toMatchObject({
    id: original.id,
    terminalId: original.terminalId,
  });
  const sub = path.join(target.cwd, "sub");
  mkdirSync(sub);
  const other = spaces.save({ name: "Other", root: sub });
  for (const input of [
    { ...target, spaceId: other.id, spaceRevision: other.revision },
    { ...target, cwd: sub },
    { ...target, provider: "codex" as const },
    { ...target, prompt: "changed" },
  ]) {
    await expect(reopen().launch(input)).rejects.toMatchObject({ code: "IDEMPOTENCY_MISMATCH" });
  }
  fake.args = ["two", "words"];
  await expect(reopen().launch(target)).rejects.toMatchObject({ code: "IDEMPOTENCY_MISMATCH" });
  const persisted = readFileSync(path.join(dir, `${original.id}.json`), "utf8");
  expect(persisted).not.toContain("two words");
  expect(persisted).not.toContain("synthetic.cmd");
  expect(fake.tries).toBe(1);
  expect(terminals).toHaveLength(1);
});

test("a transient Pi help probe failure replays the original terminal and native ID", async () => {
  const { target, reopen, fake, terminals } = fixture();
  const input = { ...target, provider: "pi" as const };
  let supportsSessionId = true;
  const resolve: SessionsDeps["resolve"] = async ({ newPiId }) => ({
    command: "synthetic-pi.cmd",
    argv: supportsSessionId && newPiId ? ["--session-id", newPiId] : [],
    ...(supportsSessionId && newPiId && { nativeSessionId: newPiId }),
    env: {},
    warnings: [],
  });
  const original = await reopen({ resolve }).launch(input);
  expect(original.nativeSessionId).toMatch(/^huhu-[a-f0-9]{64}$/);
  expect(terminals[0]?.argv).toEqual(["synthetic-pi.cmd", "--session-id", original.nativeSessionId]);
  supportsSessionId = false;
  expect(await reopen({ resolve }).launch(input)).toMatchObject({
    id: original.id,
    terminalId: original.terminalId,
    nativeSessionId: original.nativeSessionId,
  });
  expect(fake.tries).toBe(1);
});

test("concurrent same-key different intent conflicts before a second run", async () => {
  const { fake, target, reopen } = fixture();
  const service = reopen();
  const first = service.launch(target);
  const different = service.launch({ ...target, provider: "codex" });
  const assertion = expect(different).rejects.toMatchObject({ code: "IDEMPOTENCY_MISMATCH" });
  expect(await first).toMatchObject({ state: "running" });
  await assertion;
  expect(fake.tries).toBe(1);
});

test("services sharing one Vault writer can claim a durable launch only once", async () => {
  const { fake, target, reopen, terminals } = fixture();
  let connected!: () => void;
  let resume!: () => void;
  const entered = new Promise<void>((resolve) => {
    connected = resolve;
  });
  const blocked = new Promise<void>((resolve) => {
    resume = resolve;
  });
  const old = reopen({
    core: async () => {
      connected();
      await blocked;
      throw new Error("first connection failed after the replacement was bound");
    },
  }).launch(target);
  await entered;
  let current;
  try {
    current = await reopen().launch(target);
  } finally {
    resume();
  }
  expect(await old).toEqual(current);
  expect(await reopen().launch(target)).toEqual(current);
  expect(fake.tries).toBe(1);
  expect(terminals).toHaveLength(1);
});

test("concurrent active services sharing one request do not each submit a Core run", async () => {
  const { fake, target, reopen, terminals } = fixture();
  const [first, second] = await Promise.all([reopen().launch(target), reopen().launch(target)]);
  expect(first).toEqual(second);
  expect(fake.tries).toBe(1);
  expect(terminals).toHaveLength(1);
});

test("a candidate needs an explicit lifecycle compatible with its exit fields", async () => {
  const { fake, target, terminals, reopen } = fixture();
  fake.fail = "lost";
  fake.listFails = true;
  await expect(reopen().launch(target)).rejects.toMatchObject({ code: "RUN_UNKNOWN" });
  const [real] = terminals.splice(0);
  fake.listFails = false;
  for (const terminal of [
    { ...real!, state: undefined },
    { ...real!, state: "live", finished_ms: 202 },
    { ...real!, state: "finished" },
  ]) {
    terminals.splice(0, terminals.length, terminal);
    await expect(reopen().launch(target)).rejects.toMatchObject({
      code: "RUN_UNKNOWN",
      details: { reason: "process_unverified" },
    });
  }
  terminals.splice(0, terminals.length, { ...real!, state: "finished", finished_ms: 202, exit_code: 7 });
  expect(await reopen().launch(target)).toMatchObject({ terminalId: real!.address, state: "exited", exitCode: 7 });
  expect(fake.tries).toBe(1);
});

test("replays the literal directory link spelling only when the old target can no longer resolve", async () => {
  const { fake, target, reopen } = fixture();
  const first = path.join(target.cwd, "first");
  const other = path.join(target.cwd, "other");
  const junction = path.join(target.cwd, "junction");
  mkdirSync(first);
  mkdirSync(other);
  symlinkSync(first, junction, process.platform === "win32" ? "junction" : "dir");
  const input = { ...target, cwd: junction };
  const original = await reopen().launch(input);
  expect(original.cwd).toBe(first);
  rmSync(junction);
  expect(await reopen().launch(input)).toMatchObject({ id: original.id, terminalId: original.terminalId, cwd: first });
  await expect(reopen().launch({ ...input, cwd: junction + "-other" })).rejects.toMatchObject({
    code: "IDEMPOTENCY_MISMATCH",
  });
  symlinkSync(other, junction, process.platform === "win32" ? "junction" : "dir");
  await expect(reopen().launch(input)).rejects.toMatchObject({ code: "IDEMPOTENCY_MISMATCH" });
  expect(fake.tries).toBe(1);
});

test("an unreadable pre-index receipt cannot be treated as proof of a fresh request", async () => {
  const { dir, fake, target, reopen } = fixture();
  const original = await reopen().launch(target);
  const index = path.join(path.dirname(dir), "launch-requests");
  for (const name of readdirSync(index)) rmSync(path.join(index, name));
  writeFileSync(path.join(dir, original.id + ".json"), '{"id":');
  await expect(reopen().launch(target)).rejects.toMatchObject({
    code: "RUN_UNKNOWN",
    details: { reason: "launch_receipt_unavailable" },
  });
  expect(fake.tries).toBe(1);
});

test.each(["empty", "list failure", "multiple", "spawn pending", "holder timeout"] as const)(
  "leaves %s unresolved across reopen and only binds a unique verified process",
  async (scenario) => {
    const { fake, target, terminals, reopen } = fixture();
    fake.fail = scenario === "holder timeout" ? "spawn-timeout" : "lost";
    fake.listFails = true;
    const first = reopen();
    await expect(first.launch(target)).rejects.toMatchObject({ code: "RUN_UNKNOWN", retryable: true });
    const [record] = first.list();
    expect(record).toMatchObject({ state: "unknown", terminalId: null });
    fake.listFails = scenario === "list failure";
    const [created] = terminals.splice(0);
    if (scenario === "multiple") terminals.push(created!, { ...created!, address: "t2", pid: 125 });
    if (scenario === "spawn pending") terminals.push({ ...created!, reason: "spawn_pending", pid: null });
    const second = reopen();
    await second.reconcile();
    expect(second.list()).toMatchObject([{ id: record!.id, state: "unknown", terminalId: null }]);
    const reason = {
      empty: "no_match",
      "list failure": "snapshot_unavailable",
      multiple: "multiple_matches",
      "spawn pending": "spawn_pending",
      "holder timeout": "no_match",
    }[scenario];
    await expect(second.launch(target)).rejects.toMatchObject({
      code: "RUN_UNKNOWN",
      details: { sessionId: record!.id, reason },
    });
    expect(fake.tries).toBe(1);
    if (!created) return;
    fake.listFails = false;
    terminals.splice(0, terminals.length, created);
    expect(await reopen().launch(target)).toMatchObject({
      id: record!.id,
      state: "running",
      terminalId: created.address,
    });
    expect(fake.tries).toBe(1);
  },
);

test.each(["before-send", "rejected"] as const)("same operation can create after %s proves no spawn", async (kind) => {
  const { target, fake, terminals, reopen } = fixture();
  fake.fail = kind;
  const first = reopen();
  await expect(first.launch(target)).rejects.toMatchObject({ code: "HERDR_UNAVAILABLE" });
  const [record] = first.list();
  expect(record).toMatchObject({ state: "failed", terminalId: null });
  expect(terminals).toHaveLength(0);
  fake.fail = null;
  expect(await reopen().launch(target)).toMatchObject({ id: record!.id, state: "running", terminalId: "t1" });
  expect(terminals).toHaveLength(1);
});

test("never adopts foreign Vault, attempt or Core generation after a lost response", async () => {
  const { target, fake, terminals, reopen } = fixture();
  fake.fail = "lost";
  fake.listFails = true;
  await expect(reopen().launch(target)).rejects.toMatchObject({ code: "RUN_UNKNOWN" });
  fake.listFails = false;
  const [created] = terminals.splice(0);
  for (const label of ["huhu.vault", "huhu.space", "huhu.session", "huhu.launch", "huhu.launch.generation"]) {
    terminals.splice(0, terminals.length, { ...created!, labels: { ...created!.labels, [label]: "foreign" } });
    await expect(reopen().launch(target)).rejects.toMatchObject({ code: "RUN_UNKNOWN" });
  }
  terminals.splice(0, terminals.length, created!);
  fake.coreId = "another-core";
  await expect(reopen().launch(target)).rejects.toMatchObject({ code: "RUN_UNKNOWN" });
  fake.coreId = "core-id";
  fake.generation = 2;
  await expect(reopen().launch(target)).rejects.toMatchObject({ code: "RUN_UNKNOWN" });
  expect(fake.tries).toBe(1);
});

test("a reused address or copied Vault record cannot be treated as the original running binding", async () => {
  const { dir, target, fake, terminals, reopen } = fixture();
  const session = await reopen().launch(target);
  const [original] = terminals;
  terminals[0] = { ...original!, created_ms: 500, pid: 178 };
  const second = reopen();
  await expect(second.kill(session.id)).rejects.toMatchObject({
    code: "RUN_UNKNOWN",
    details: { reason: "binding_lost" },
  });
  await expect(second.launch(target)).rejects.toMatchObject({ code: "RUN_UNKNOWN" });
  expect(second.list()[0]).toMatchObject({ id: session.id, state: "unknown", terminalId: null });
  expect(fake.tries).toBe(1);
  const copied = path.join(path.dirname(dir), "copied");
  mkdirSync(copied);
  copyFileSync(path.join(dir, `${session.id}.json`), path.join(copied, `${session.id}.json`));
  const otherVault = reopen({ dir: copied, vaultId: "vault-other" });
  expect(otherVault.list()).toEqual([]);
  const otherMachine = reopen({ dir: copied, spaces: new SpaceStore(path.join(copied, "spaces"), "machine-other") });
  expect(otherMachine.list()).toEqual([]);
});
