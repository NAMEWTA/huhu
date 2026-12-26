import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { attachTerminal, HerdrCore } from "@huhu/herdr-client";
import { Vault } from "@huhu/vault";
import { expect, test, vi } from "vitest";
import { HcMachineUpdates } from "../src/engine/hc-machine-updates.js";
import type { HcHostRuntime } from "../src/engine/hc-host-runtime.js";
import { HcMachines, machineAddArgs } from "../src/engine/hc-machines.js";
import { processBinding, type Terminal } from "../src/engine/launch-binding.js";
import { SpaceStore } from "../src/engine/spaces.js";
import { TargetWorkspaces, targetDocument } from "../src/engine/target-workspaces.js";
import { machineAddInput } from "../src/shared/machines.js";
import { startHcMachineCore } from "./fixtures/hc-machine-core.js";
import { homecliBaseline } from "./fixtures/homecli-baseline.js";

const requestId = (digit: number) => `hc-terminal-${String(digit).padStart(32, "0")}`;
const via = '"C:\\Program Files\\浏览 器\\relay.exe" "a\\\"b"';

async function prepare(ssh = true, respond?: Parameters<typeof startHcMachineCore>[0]) {
  const root = await mkdtemp(path.join(tmpdir(), "huhu-hc-machine-test-"));
  const fake = await startHcMachineCore(respond);
  const core = new HerdrCore({
    bin: process.execPath,
    vaultId: homecliBaseline.vaultId,
    machineId: homecliBaseline.engineDeviceId,
    runtimeDir: root,
    borrowedEndpoint: fake.endpoint,
    session: "fixture-session",
  });
  const env = { home: root, ssh: () => (ssh ? "/fixture/ssh" : null), platform: process.platform };
  const scope = {
    vaultId: homecliBaseline.vaultId,
    deviceId: homecliBaseline.engineDeviceId,
    stateDir: path.join(root, "terminals"),
    readOnly: false,
    signal: new AbortController().signal,
  };
  return {
    root,
    fake,
    core,
    scope,
    machines: new HcMachines(core, scope, env),
    reopen: () => new HcMachines(core, scope, env),
    close: async () => {
      core.dispose();
      await fake.close();
      await rm(root, { recursive: true, force: true });
    },
  };
}

test("同机检测共享一次在途更新，复读该目标版本并隔离本机和其他机器", async () => {
  const versions = new Map([
    ["host-box", "0.1.22"],
    ["host-lab", "0.1.22"],
  ]);
  const f = await prepare(true, ({ method, params }) => {
    if (method !== "machine.exec") return;
    const id = String(params.on);
    const argv = params.argv as string[];
    if (argv[0] !== "hc" || !versions.has(id)) return;
    if (argv[1] === "update") {
      versions.set(id, argv.at(-1)!);
      f.fake.machines.get("box")!.state = "unreachable";
      return { error: { kind: "unavailable", message: "目标更新后重启了中继" } };
    }
    const stdout = argv[1] === "--version" ? `hc ${versions.get(id)}` : JSON.stringify({ now: versions.get(id) });
    return {
      result: {
        code: 0,
        stdout: Buffer.from(stdout).toString("base64"),
        stderr: "",
        truncated: false,
        timed_out: false,
      },
    };
  });
  try {
    for (const name of ["box", "lab"])
      await f.machines.add({ kind: "via", name, command: via }, requestId(name === "box" ? 95 : 96), false);
    const latestRelease = vi.fn(async () => "0.1.25");
    const inspectExecutable = vi.fn(async () => ({ version: "0.1.25" }));
    const update = vi.fn();
    const runtime = { latestRelease, inspectExecutable, update } as unknown as HcHostRuntime;
    const operations = new HcMachineUpdates(f.core, runtime, f.machines, new AbortController().signal);
    const box = { id: "host-box", name: "box" };
    const check = operations.check(box);
    expect(operations.snapshot()[box.id]?.phase).toBe("checking");
    expect(operations.check(box)).toBe(check);
    await expect(check).resolves.toEqual({ phase: "updated", version: "0.1.25", latest: "0.1.25" });
    expect(
      f.fake.calls
        .filter(({ method, params }) => method === "machine.exec" && (params.argv as string[])[1] === "update")
        .map(({ params }) => params.on),
    ).toEqual(["host-box"]);
    expect(versions.get("host-lab")).toBe("0.1.22");
    expect(update).not.toHaveBeenCalled();
    expect(inspectExecutable).not.toHaveBeenCalled();
    await expect(operations.check(box)).resolves.toMatchObject({ phase: "latest" });
    await expect(operations.check()).resolves.toMatchObject({ phase: "latest", version: "0.1.25" });
    expect(latestRelease).toHaveBeenCalledTimes(3);
    inspectExecutable.mockResolvedValueOnce({ version: "0.1.26" });
    await expect(operations.check()).resolves.toMatchObject({ phase: "ahead", version: "0.1.26", latest: "0.1.25" });
    latestRelease.mockRejectedValueOnce(new Error("发行源不可达"));
    await expect(operations.check(box)).resolves.toMatchObject({
      phase: "failed",
      reason: "发行源不可达",
      version: "0.1.25",
    });
    await expect(operations.check(box)).resolves.toMatchObject({ phase: "latest" });
    f.fake.machines.get("box")!.state = "needs_login";
    await expect(operations.check(box)).resolves.toMatchObject({ phase: "failed", version: "0.1.25" });
    expect(
      f.fake.calls.filter(
        ({ method, params }) => method === "machine.exec" && (params.argv as string[])[1] === "update",
      ),
    ).toHaveLength(1);
    f.fake.machines.get("box")!.state = "needs_update";
    const repair = operations.check(box);
    await expect
      .poll(() =>
        f.fake.calls.some(
          ({ method, params }) => method === "terminal.run" && (params.argv as string[]).includes("update"),
        ),
      )
      .toBe(true);
    const maintenance = [...f.fake.terminals.values()].find(({ argv }) => argv?.includes("update"))!;
    f.fake.machines.get("box")!.state = "unreachable";
    Object.assign(maintenance, { state: "finished", pid: null, finished_ms: maintenance.created_ms + 1, exit_code: 0 });
    await expect(repair).resolves.toMatchObject({ phase: "latest", version: "0.1.25" });
    expect(
      f.fake.calls.filter(
        ({ method, params }) => method === "machine.exec" && (params.argv as string[])[1] === "update",
      ),
    ).toHaveLength(1);
  } finally {
    await f.close();
  }
});

test("只读借用连接不启动服务，保留独立 Core 和进程", async () => {
  const f = await prepare();
  try {
    expect(await f.machines.list(false)).toMatchObject({ ownership: "borrowed", machines: [] });
    expect(f.core.commandEnvironment()).toEqual({ HC_SOCKET: f.fake.endpoint, HC_SESSION: "fixture-session" });
    await expect(f.core.stop()).rejects.toMatchObject({ code: "HERDR_UNAVAILABLE" });
    f.core.dispose();
    expect(await f.machines.list(false)).toMatchObject({ core: { id: "fixture-engine-core" } });
    expect(f.fake.calls.map(({ method }) => method)).not.toContain("server.stop");
  } finally {
    await f.close();
  }
});

test("分别通过 Host 别名、带端口目标和原样 --via 添加，并在每个目标打开 Shell", async () => {
  const f = await prepare();
  try {
    const sshDir = path.join(f.root, ".ssh");
    await mkdir(path.join(sshDir, "config.d"), { recursive: true });
    await writeFile(path.join(sshDir, "config"), "Host terminal-box *.wild # ignored\nInclude config.d/*.conf\n");
    await writeFile(path.join(sshDir, "config.d", "work.conf"), "Host an-alias !excluded\n");
    expect((await f.machines.connectionOptions()).aliases).toEqual(["an-alias", "terminal-box"]);
    const inputs = [
      machineAddInput.parse({ kind: "ssh", target: "terminal-box", name: "ubuntu26" }),
      machineAddInput.parse({ kind: "ssh", target: "user@some-host:2222", name: "box" }),
      machineAddInput.parse({ kind: "via", command: via, name: "sandbox", temporary: true, session: "test-session" }),
    ];
    for (const [index, target] of inputs.entries()) {
      expect(await f.machines.add(target, requestId(index + 1), false)).toEqual({ kind: "added" });
    }
    expect(f.fake.calls.filter(({ method }) => method === "machine.add").map(({ params }) => params)).toEqual([
      { target: "terminal-box", name: "ubuntu26", temporary: false },
      { target: "user@some-host:2222", name: "box", temporary: false },
      { via, name: "sandbox", session: "test-session", temporary: true },
    ]);
    expect(machineAddArgs(inputs[2]!)).toEqual([
      "machine",
      "add",
      "--name",
      "sandbox",
      "--session",
      "test-session",
      "--temp",
      "--via",
      via,
    ]);

    const status = (await f.machines.list(false)).machines;
    const selected = status.map(({ id, name }) => ({ id, name }));
    for (const [index, machine] of selected.entries()) {
      const result = await f.machines.shell(machine, homecliBaseline.workspaces.box.space.root, requestId(index + 5));
      const current = await f.machines.terminal(result.id);
      const stream = await attachTerminal(f.fake.endpoint, {
        terminal: result.address,
        cols: 80,
        rows: 25,
        verify: current.verify,
        verifyTerminal: current.verifyTerminal,
      });
      try {
        const output: Buffer[] = [];
        stream.onData((bytes) => output.push(bytes));
        const input = Buffer.from([255, index, 0, 254]);
        stream.write(input);
        await expect.poll(() => Buffer.concat(output).includes(input)).toBe(true);
        expect(Buffer.concat(output)).toEqual(Buffer.concat([f.fake.data, Buffer.from("fixture-ready"), input]));
      } finally {
        stream.close();
      }
    }
    expect(f.fake.attached).toEqual(["ubuntu26/t3", "box/t3", "sandbox/t3"]);
  } finally {
    await f.close();
  }
});

test("首次指纹和 needs_login 可在可见终端继续，离线保留原错误", async () => {
  const f = await prepare();
  try {
    const input = machineAddInput.parse({ kind: "ssh", target: "login-needed", name: "pending" });
    expect(await f.machines.add(input, requestId(1), false)).toMatchObject({ kind: "requires-terminal" });
    expect(await f.machines.add(input, requestId(1), true)).toMatchObject({ kind: "terminal" });
    await f.machines.add(machineAddInput.parse({ kind: "via", name: "box", command: via }), requestId(2), false);
    await f.machines.connect({ id: "host-box", name: "box" });
    await f.machines.maintain("login", { id: "host-box", name: "box" }, requestId(3));
    await f.machines.maintain("update", { id: "host-box", name: "box" }, requestId(4));
    const runs = f.fake.calls.filter(({ method }) => method === "terminal.run").map(({ params }) => params);
    expect(runs.map(({ argv }) => argv)).toEqual([
      [process.execPath, "machine", "add", "--name", "pending", "--", "login-needed"],
      [process.execPath, "machine", "login", "--", "box"],
      [process.execPath, "machine", "update", "--", "box"],
    ]);
    expect(
      runs.every(
        ({ env, no_parent }) => no_parent && JSON.stringify(env) === JSON.stringify(f.core.commandEnvironment()),
      ),
    ).toBe(true);
    const first = machineAddInput.parse({ kind: "ssh", target: "first-key", name: "first" });
    const retry = requestId(21);
    expect(await f.machines.add(first, retry, false)).toMatchObject({
      kind: "requires-terminal",
      reason: /Host key verification failed/u,
    });
    expect(await f.machines.add(first, retry, true)).toMatchObject({ kind: "terminal" });
    expect(f.fake.calls.filter(({ method }) => method === "terminal.run").at(-1)?.params.argv).toEqual([
      process.execPath,
      "machine",
      "add",
      "--name",
      "first",
      "--",
      "first-key",
    ]);
    await expect(
      f.machines.add(machineAddInput.parse({ kind: "ssh", target: "offline", name: "offline" }), requestId(22), false),
    ).rejects.toMatchObject({ kind: "unreachable", message: /Connection timed out/u });
    expect(f.fake.calls.filter(({ method }) => method === "machine.connect")).toHaveLength(1);
  } finally {
    await f.close();
  }
});

test("丢失连接后按原地址重新附着，复用启动收据并拒绝进程替换", async () => {
  const f = await prepare(true);
  try {
    const id = requestId(7);
    const machine = { id: "host-box", name: "box" };
    await f.machines.add(
      machineAddInput.parse({ kind: "ssh", target: "user@host:2222", name: "box" }),
      requestId(1),
      false,
    );
    const before = await f.machines.shell(machine, "/srv/app", id);
    const first = await f.machines.terminal(id);
    const attach = () =>
      attachTerminal(f.fake.endpoint, {
        terminal: first.view.address,
        cols: 80,
        rows: 25,
        verify: first.verify,
        verifyTerminal: first.verifyTerminal,
      });
    const stream = await attach();
    stream.write(Buffer.from("exactly-once"));
    await expect.poll(() => f.fake.input.length).toBe(1);
    f.fake.disconnect();
    await expect.poll(() => f.core.connected).toBeNull();
    const restartedEngine = f.reopen();
    expect(await restartedEngine.shell(machine, "/srv/app", id)).toEqual(before);
    const second = await attach();
    second.close();
    expect(f.fake.attached).toEqual(["box/t3", "box/t3"]);
    expect(f.fake.calls.filter(({ method }) => method === "terminal.run")).toHaveLength(1);
    expect(f.fake.input.map((bytes) => bytes.toString())).toEqual(["exactly-once"]);
    f.fake.machines.get("box")!.state = "needs_login";
    await expect(restartedEngine.terminal(id)).rejects.toMatchObject({ code: "HERDR_UNAVAILABLE" });
    f.fake.machines.get("box")!.state = "connected";
    await restartedEngine.change("rename", machine, "renamed");
    expect((await restartedEngine.terminal(id)).view.address).toBe("renamed/t3");
    f.fake.terminals.get("renamed/t3")!.pid++;
    await expect(restartedEngine.terminal(id)).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    expect(f.fake.attached).toHaveLength(2);
  } finally {
    await f.close();
  }
});

test("拒绝删除本机、只读机器或同名替换的机器", async () => {
  const f = await prepare();
  try {
    const target = { id: "host-box", name: "box" };
    await f.machines.add({ kind: "via", name: "box", command: via }, requestId(1), false);
    await expect(f.machines.change("remove", { id: "local", name: "box" })).rejects.toThrow("本机");
    await expect(f.machines.change("remove", { id: "fixture-engine-core", name: "box" })).rejects.toThrow("本机");
    const readOnly = new HcMachines(f.core, { ...f.scope, readOnly: true });
    await expect(readOnly.change("remove", target)).rejects.toThrow("可写");
    f.fake.machines.get("box")!.id = "replacement";
    await expect(f.machines.change("remove", target)).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    await expect(f.machines.change("remove", { id: "replacement", name: "old" })).rejects.toMatchObject({
      code: "VERSION_CONFLICT",
    });
    expect(f.fake.calls.some(({ method }) => method === "machine.rm")).toBe(false);
  } finally {
    await f.close();
  }
});

test("中继撤销失败先重查，在册时可重新附着，重试删除只发送一次且保留远端终端", async () => {
  const f = await prepare();
  try {
    const target = { id: "host-box", name: "box" };
    await f.machines.add({ kind: "via", name: "box", command: via }, requestId(1), false);
    const shell = await f.machines.shell(target, "/work", requestId(2));
    const close = vi.fn().mockImplementationOnce(() => {
      throw new Error("撤销中继失败");
    });
    (await f.machines.terminal(shell.id)).watchRelay(close);
    await expect(f.machines.change("remove", target)).rejects.toThrow("撤销中继失败");
    expect(f.fake.calls.at(-1)?.method).toBe("machine.list");
    expect(f.fake.calls.some(({ method }) => method === "machine.rm")).toBe(false);
    const reattached = vi.fn();
    (await f.machines.terminal(shell.id)).watchRelay(reattached);
    expect(reattached).not.toHaveBeenCalled();
    const removing = f.machines.change("remove", target);
    await expect(f.machines.change("remove", target)).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    await expect(removing).resolves.toEqual({ ok: true });
    expect(reattached).toHaveBeenCalledOnce();
    expect(f.fake.calls.filter(({ method }) => method === "machine.rm")).toHaveLength(1);
    expect(f.fake.terminals.get(shell.address)?.state).toBe("live");
    expect(await f.machines.list(false)).toMatchObject({ machines: [], recent: [] });
    expect(await f.machines.observationTargets()).toEqual([]);
  } finally {
    await f.close();
  }
});

test("移除响应丢失按真实登记判断，仍在册时不能报告成功", async () => {
  let removed = false;
  const f = await prepare(true, ({ method }) => {
    if (method !== "machine.rm") return;
    if (removed) f.fake.machines.delete("box");
    return { error: { kind: "unavailable", message: "移除响应丢失" } };
  });
  try {
    const target = { id: "host-box", name: "box" };
    await f.machines.add({ kind: "via", name: "box", command: via }, requestId(1), false);
    f.fake.machines.get("box")!.state = "failed";
    await expect(f.machines.change("remove", target)).rejects.toThrow("移除响应丢失");
    expect(f.fake.calls.at(-1)?.method).toBe("machine.list");
    removed = true;
    await expect(f.machines.change("remove", target)).resolves.toEqual({ ok: true });
    expect(f.fake.calls.at(-1)?.method).toBe("machine.list");
    await expect(f.machines.change("remove", target)).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    expect(f.fake.calls.filter(({ method }) => method === "machine.rm")).toHaveLength(2);
  } finally {
    await f.close();
  }
});

test("移除后 Core 暂时无法重查，恢复时按登记补清理且不重发删除", async () => {
  let unavailable = false;
  const f = await prepare(true, ({ method }) => {
    if (method === "machine.rm") unavailable = true;
    if (method === "machine.list" && unavailable) return { error: { kind: "unavailable", message: "无法核对登记" } };
    return;
  });
  try {
    const target = { id: "host-box", name: "box" };
    await f.machines.add({ kind: "via", name: "box", command: via }, requestId(1), false);
    await expect(f.machines.change("remove", target)).rejects.toThrow("无法核对登记");
    unavailable = false;
    expect((await f.machines.list(false)).machines).toEqual([]);
    await expect(f.machines.change("remove", target)).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    expect(f.fake.calls.filter(({ method }) => method === "machine.rm")).toHaveLength(1);
  } finally {
    await f.close();
  }
});

test("移除后的平台清理中断，下次读取只补清理", async () => {
  const f = await prepare();
  try {
    const target = { id: "host-box", name: "box" };
    await f.machines.add({ kind: "via", name: "box", command: via }, requestId(1), false);
    const platforms = f.machines["platforms"];
    const key = "fixture-engine-core:host-box";
    platforms.set(key, { os: "linux", arch: "x64" });
    vi.spyOn(platforms, "delete").mockImplementationOnce(() => {
      throw new Error("平台清理中断");
    });
    await expect(f.machines.change("remove", target)).rejects.toThrow("平台清理中断");
    expect((await f.machines.list(false)).machines).toEqual([]);
    expect(platforms.has(key)).toBe(false);
    expect(f.fake.calls.filter(({ method }) => method === "machine.rm")).toHaveLength(1);
  } finally {
    await f.close();
  }
});

test("缺少宿主 OpenSSH 时保留自定义传输入口", async () => {
  const f = await prepare(false);
  try {
    expect((await f.machines.connectionOptions()).sshAvailable).toBe(false);
    await expect(f.machines.add({ kind: "ssh", target: "host" }, requestId(1), false)).rejects.toThrow("OpenSSH");
    expect(await f.machines.add({ kind: "via", command: via, name: "box" }, requestId(2), false)).toEqual({
      kind: "added",
    });
  } finally {
    await f.close();
  }
});

const realHc = process.env["HUHU_TEST_HOMECLI_HC"];

test.runIf(process.platform === "linux" && Boolean(realHc))(
  "Linux HC 0.1.22 在两个隔离本机 Core 间通过 --via 转发并重新附着",
  async () => {
    const root = await mkdtemp(path.join(tmpdir(), "huhu-via-live-"));
    const vault = await Vault.open(root, { create: true });
    const scope = {
      vaultId: homecliBaseline.vaultId,
      deviceId: homecliBaseline.engineDeviceId,
      stateDir: path.join(root, "terminals"),
      readOnly: false,
      signal: new AbortController().signal,
    };
    function isolated(name: string) {
      return new HerdrCore({
        bin: realHc!,
        vaultId: scope.vaultId,
        machineId: scope.deviceId,
        runtimeDir: path.join(root, name),
        socketName: `hc-via-${path.basename(root)}-${name}`,
        session: name,
      });
    }
    const origin = isolated("origin");
    const peer = isolated("peer");
    const bridge = path.join(root, "带 空格's relay.py");
    const log = path.join(root, "argv.json");
    const quote = (value: string) => "'" + value.replaceAll("'", "'\\''") + "'";
    await writeFile(
      bridge,
      [
        "import json, os, sys",
        "from pathlib import Path",
        `Path(${JSON.stringify(log)}).write_text(json.dumps(sys.argv[1:], ensure_ascii=False), encoding="utf8")`,
        `binary = ${JSON.stringify(realHc)}`,
        `env = dict(os.environ, **json.loads(${JSON.stringify(JSON.stringify(peer.commandEnvironment()))}))`,
        'os.execve(binary, [binary, "connect"], env)',
      ].join("\n"),
      { mode: 0o600 },
    );

    try {
      const machines = new HcMachines(origin, scope);
      expect(await machines.list(false)).toMatchObject({ ownership: "owned", core: null });
      const peerClient = await peer.ensure();
      expect(await peerClient.call("server.status")).toMatchObject({ version: "0.1.22" });
      const argument = '中文 "引号"';
      const command = `python3 ${quote(bridge)} ${quote(argument)}`;
      expect(
        await machines.add({ kind: "via", name: "box", command, session: "peer" }, requestId(1), true),
      ).toMatchObject({ kind: "terminal", terminal: { address: /^t[0-9a-z]+$/u } });
      let target: { name: string; id: string } | undefined;
      await expect
        .poll(async () => {
          const found = (await machines.list(false)).machines.find((item) => item.name === "box");
          if (found) target = { id: found.id, name: found.name };
          return found?.state;
        })
        .toBe("connected");
      expect(await origin.ensure().then((client) => client.call("server.status"))).toMatchObject({ version: "0.1.22" });
      const directory = path.join(root, "peer-work");
      await mkdir(directory);
      await writeFile(path.join(directory, "site.txt"), "read through HC\n");
      const spaces = new SpaceStore(path.join(vault.stateDir, "homecli", "spaces"), scope.deviceId, undefined, {
        vaultRoot: root,
      });
      const workspaces = new TargetWorkspaces(origin, machines, spaces, vault.files, vault.id);
      const workspace = await workspaces.save({ machineId: target!.id, name: "peer workspace", directory });
      const selection = { spaceId: workspace.id, spaceRevision: workspace.revision };
      expect(await workspaces.file(selection, "site.txt")).toEqual({ kind: "text", text: "read through HC\n" });
      expect(await workspaces.filesList(selection, "")).toMatchObject({
        entries: [{ name: "site.txt", path: "site.txt", directory: false }],
      });
      const { terminal: launched } = await workspaces.launch({
        ...selection,
        baseVersion: 0,
        target: { kind: "tab" },
        id: requestId(2),
        provider: "shell",
      });
      const originClient = await origin.ensure();
      const binding = spaces.remote(workspace.id, workspace.revision);
      const name = targetDocument(vault.id, binding.machineId, binding.coreId, workspace.id);
      expect(await originClient.call("doc.get", { name })).toMatchObject({ version: 1 });
      expect(launched.address).toMatch(/^box\/t[0-9a-z]+$/u);
      const borrowed = new HerdrCore({
        bin: realHc!,
        vaultId: scope.vaultId,
        machineId: scope.deviceId,
        runtimeDir: scope.stateDir,
        borrowedEndpoint: origin.endpoint,
        session: "origin",
      });
      const borrowedMachines = new HcMachines(borrowed, scope);
      try {
        for (const value of [41, 42]) {
          const verified = await borrowedMachines.terminal(launched.id);
          const terminal = await attachTerminal(borrowed.endpoint, {
            terminal: verified.view.address,
            cols: 90,
            rows: 25,
            verify: verified.verify,
            verifyTerminal: verified.verifyTerminal,
          });
          try {
            let output = "";
            terminal.onData((bytes) => {
              output += bytes.toString("utf8");
            });
            terminal.write(Buffer.from(`printf 'PROOF-%d\\n' "$((1+${value}))"\n`));
            await expect.poll(() => output.includes(`PROOF-${value + 1}`)).toBe(true);
          } finally {
            terminal.close();
          }
          borrowed.dispose();
        }
        const external = await peerClient.call<{ address: string }>("terminal.run", {
          argv: ["/bin/sh"],
          cwd: directory,
        });
        const address = `box/${external.address}`;
        const snapshot = await originClient.call<Terminal & { cols: number; rows: number }>("terminal.get", {
          terminal: address,
        });
        const externalBinding = processBinding(snapshot)!;
        await expect(
          borrowedMachines.attachDiscovered("other-core", target!.id, externalBinding, "外部 Shell"),
        ).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
        await expect(
          borrowedMachines.attachDiscovered(binding.coreId, null, externalBinding, "外部 Shell"),
        ).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
        const discovered = await borrowedMachines.attachDiscovered(
          binding.coreId,
          target!.id,
          externalBinding,
          "外部 Shell",
        );
        expect(borrowedMachines.allowsInput(discovered.id)).toBe(false);
        const verified = await borrowedMachines.terminal(discovered.id);
        const terminal = await attachTerminal(borrowed.endpoint, {
          terminal: address,
          cols: 0,
          rows: 0,
          verify: verified.verify,
          verifyTerminal: verified.verifyTerminal,
        });
        try {
          expect(await peerClient.call("terminal.get", { terminal: external.address })).toMatchObject({
            cols: snapshot.cols,
            rows: snapshot.rows,
          });
          terminal.resize(91, 26);
          await expect
            .poll(() => peerClient.call("terminal.get", { terminal: external.address }))
            .toMatchObject({ cols: 91, rows: 26 });
          let output = "";
          terminal.onData((bytes) => {
            output += bytes.toString("utf8");
          });
          terminal.write(Buffer.from("printf 'EXTERNAL-%d\\n' $((20+22))\n"));
          await expect.poll(() => output.includes("EXTERNAL-42")).toBe(true);
        } finally {
          terminal.close();
        }
        expect(await peerClient.call("terminal.get", { terminal: external.address })).toMatchObject({ state: "live" });

        const { readFile } = await import("node:fs/promises");
        const argv = JSON.parse(await readFile(log, "utf8")) as string[];
        expect(argv[0]).toBe(argument);
        expect(argv).toHaveLength(2);
        expect(argv[1]).toContain("connect");
        const remaining = await peerClient.call<{ terminals: unknown[] }>("terminal.list", { all: true });
        expect(remaining.terminals).toHaveLength(2);
      } finally {
        borrowed.dispose();
      }
    } finally {
      try {
        await origin.stop({ requireConfirmation: true });
      } finally {
        try {
          await peer.stop({ requireConfirmation: true });
        } finally {
          try {
            await vault.close();
          } finally {
            await rm(root, { recursive: true, force: true });
          }
        }
      }
    }
  },
  30_000,
);

test("同一借用机器列表逐次解析，不复用旧值，且只向工作台投影已知字段", async () => {
  const wire = { id: "host-demo", name: "demo", host: "local", target: "demo", version: "1", state: "idle" };
  let response: unknown = { machines: [{ ...wire, nextVersionField: "ignored" }], nextEnvelopeField: true };
  const f = await prepare(true, ({ method }) => (method === "machine.list" ? { result: response } : undefined));
  try {
    const read = () => f.machines.list(false, undefined, false);
    expect((await read()).machines).toEqual([
      { ...wire, session: null, temporary: false, keepsRunningAfterLogout: null },
    ]);
    response = { machines: [{ ...wire, state: 7 }] };
    await expect(read()).rejects.toMatchObject({
      issues: expect.arrayContaining([expect.objectContaining({ path: ["machines", 0, "state"] })]),
    });
    response = {
      machines: [{ ...wire, state: "ready", session: "session-current", temporary: true, os: "linux", arch: "arm64" }],
    };
    expect((await read()).machines).toEqual([
      {
        ...wire,
        state: "ready",
        session: "session-current",
        temporary: true,
        keepsRunningAfterLogout: null,
        os: "linux",
        arch: "arm64",
      },
    ]);
    expect(f.fake.calls.filter(({ method }) => method === "machine.list")).toHaveLength(3);
  } finally {
    await f.close();
  }
});
