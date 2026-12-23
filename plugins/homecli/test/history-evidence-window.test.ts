import { appendFile, mkdir, mkdtemp, rename, rm, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { createNativeHistoryConsumerFixture, NativeHistorySource, type NativeHistoryProvider } from "@huhu/contracts";
import { HerdrCore } from "@huhu/herdr-client";
import { expect, test } from "vitest";
import { NativeHistory } from "../src/engine/history/evidence-window.js";
import { historyFiles } from "../src/engine/history/host-files.js";
import { HistoryProjection } from "../src/engine/history/scanner.js";
import { SpaceStore } from "../src/engine/spaces.js";
import { startHcHistoryCore } from "./fixtures/hc-history-core.js";

const session = "019a7c31-2b9e-7c12-85fd-98abc0123500";
const line = (value: unknown) => `${JSON.stringify(value)}\n`;
function event(provider: NativeHistoryProvider, quote: string, index: number, cwd: string) {
  if (provider === "claude")
    return {
      type: "user",
      cwd,
      uuid: `e${index}`,
      parentUuid: index ? `e${index - 1}` : null,
      message: { content: [{ type: "text", text: quote }] },
    };
  if (provider === "pi")
    return {
      type: "message",
      id: `e${index}`,
      parentId: index ? `e${index - 1}` : null,
      message: { role: "user", content: [{ type: "text", text: quote }] },
    };
  return {
    type: "response_item",
    id: `e${index}`,
    payload: { type: "message", role: "user", content: [{ type: "input_text", text: quote }] },
  };
}

function header(provider: NativeHistoryProvider, cwd: string) {
  if (provider === "codex") return line({ type: "session_meta", payload: { id: session, cwd } });
  if (provider === "pi") return line({ type: "session", id: session, cwd });
  return "";
}

test("原生历史按已核实的关联检出过滤，所选来源保留检出身份", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "huhu-native-checkout-"));
  const workspace = path.join(root, "main");
  const review = path.join(root, "review");
  const home = path.join(root, "home");
  const git = (...args: string[]) =>
    execFileSync("git", [
      "-C",
      workspace,
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=fixture@example.invalid",
      "-c",
      "commit.gpgsign=false",
      ...args,
    ]);
  try {
    await mkdir(workspace);
    git("init", "-b", "main");
    git("commit", "--allow-empty", "-m", "initial");
    git("worktree", "add", "-b", "review", review);
    const directory = path.join(home, ".codex", "sessions");
    await mkdir(directory, { recursive: true });
    await writeFile(
      path.join(directory, "rollout-main.jsonl"),
      header("codex", workspace) + line(event("codex", "主树原句", 0, workspace)),
    );
    await writeFile(
      path.join(directory, "rollout-review.jsonl"),
      header("codex", review) + line(event("codex", "关联检出原句", 0, review)),
    );
    const core = new HerdrCore({
      bin: process.execPath,
      vaultId: "vault-fixture",
      machineId: "local",
      runtimeDir: root,
      borrowedEndpoint: path.join(root, "absent.sock"),
    });
    const spaces = new SpaceStore(path.join(root, ".huhu", "homecli", "spaces"), "local", undefined, {
      vaultRoot: root,
    });
    const space = spaces.save({ name: "项目", root: workspace });
    const history = new NativeHistory(
      historyFiles({
        core,
        spaces,
        projection: new HistoryProjection(),
        vaultId: "vault-fixture",
        env: () => ({}),
        home,
      }),
    );
    const input = { machineId: "local", spaceId: space.id, spaceRevision: space.revision, provider: "codex" } as const;
    expect((await history.list(input)).entries.map(({ cwd }) => cwd)).toEqual([workspace]);
    const [row] = (await history.list({ ...input, checkoutRoot: review })).entries;
    expect(row).toMatchObject({ cwd: review, checkoutRoot: review });
    const { title: _title, cwd: _cwd, updatedAt: _updatedAt, partial: _partial, ...source } = row!;
    await expect(history.read({ source }, () => true)).resolves.toMatchObject({
      state: "exact",
      fragments: [{ quote: "关联检出原句" }],
    });
    await expect(history.read({ source: { ...source, checkoutRoot: workspace } }, () => true)).resolves.toMatchObject({
      state: "missing",
    });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

for (const provider of ["codex", "claude", "pi"] as const) {
  test(`${provider} 源读取超出预览上限的原句，识别未结束行、追加、轮转与缺源`, async () => {
    const root = await mkdtemp(path.join(tmpdir(), "huhu-native-evidence-"));
    const home = path.join(root, "home");
    const workspace = path.join(root, "project");
    const storage = {
      codex: [".codex", "sessions", "2026", "11", "30"],
      claude: [".claude", "projects", "project"],
      pi: [".pi", "agent", "sessions", "project"],
    }[provider];
    const directory = path.join(home, ...storage);
    await mkdir(directory, { recursive: true });
    await mkdir(workspace);
    const file = path.join(directory, `${provider === "codex" ? "rollout-2026-" : ""}${session}.jsonl`);
    const first = event(provider, "最早一条可核对原句", 0, workspace);
    const longHistory = Array.from({ length: 400 }, (_, i) =>
      line(event(provider, "a".repeat(12_000), i + 1, workspace)),
    ).join("");
    const final = line(event(provider, "追加完成后的原句", 401, workspace));
    await writeFile(file, header(provider, workspace) + line(first) + longHistory + final.slice(0, -1));
    const core = new HerdrCore({
      bin: process.execPath,
      vaultId: "vault-fixture",
      machineId: "local",
      runtimeDir: root,
      borrowedEndpoint: path.join(root, "absent.sock"),
    });
    const spaces = new SpaceStore(path.join(root, ".huhu", "homecli", "spaces"), "local", undefined, {
      vaultRoot: root,
    });
    const space = spaces.save({ name: "项目", root: workspace });
    const open = () =>
      new NativeHistory(
        historyFiles({
          core,
          spaces,
          projection: new HistoryProjection(),
          vaultId: "vault-fixture",
          env: () => ({}),
          home,
        }),
      );
    const target = { machineId: "local", spaceId: space.id, spaceRevision: space.revision, provider };
    const locate = async () => NativeHistorySource.parse(omitRow((await open().list(target)).entries[0]!));
    try {
      const source = await locate();
      const firstPage = await open().read({ source, limit: 1 }, () => true);
      expect(firstPage.fragments[0]).toMatchObject({
        quote: "最早一条可核对原句",
        nativeEventId: "e0",
        parentEventId: null,
      });
      expect((await open().read({ source, limit: 1 }, () => true)).fragments).toEqual(firstPage.fragments);
      let state = firstPage;
      while (state.cursor) state = await open().read({ source, cursor: state.cursor }, () => true);
      expect(state.omissions).toEqual(["incomplete-line"]);
      await appendFile(file, "\n");
      expect((await open().read({ source, cursor: firstPage.cursor! }, () => true)).state).toBe("changed");
      const appended = await locate();
      expect((await open().read({ source: appended, limit: 1 }, () => true)).fragments[0]?.eventId).toBe(
        firstPage.fragments[0]?.eventId,
      );
      await rename(file, `${file}.old`);
      expect((await open().read({ source: appended }, () => true)).state).toBe("missing");
      await writeFile(file, header(provider, workspace) + line(first));
      const replacement = await locate();
      expect(replacement.sourceId).not.toBe(appended.sourceId);
      expect(
        (
          await open()
            .read({ source: replacement, cursor: firstPage.cursor! }, () => true)
            .catch((error) => error)
        ).code,
      ).toBe("INVALID_INPUT");
    } finally {
      core.dispose();
      await rm(root, { recursive: true, force: true });
    }
  });
}

function omitRow<R extends { title: string; cwd: string; updatedAt: string }>({
  title: _title,
  cwd: _cwd,
  updatedAt: _updatedAt,
  ...source
}: R) {
  return source;
}

test("同一路径和原生会话在两台 HC machine 返回独立原句，撤权后游标失效", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "huhu-history-machines-"));
  const machines = ["host-box", "host-lab"] as const;
  const fake = await startHcHistoryCore();
  const core = new HerdrCore({
    bin: process.execPath,
    vaultId: "fixture",
    machineId: "local",
    runtimeDir: root,
    borrowedEndpoint: fake.endpoint,
  });
  try {
    const client = await core.ensure();
    const spaces = new SpaceStore(path.join(root, ".huhu", "homecli", "spaces"), "local", undefined, {
      vaultRoot: root,
    });
    const port = new NativeHistory(
      historyFiles({ core, spaces, projection: new HistoryProjection(), vaultId: "fixture", env: () => ({}) }),
    );
    const sources = [];
    for (const machineId of machines) {
      await client.call("machine.add", { name: machineId.slice(5), via: "/fixture" });
      const space = spaces.saveRemote(
        { name: machineId },
        { machineId, coreId: "fixture-engine-core", root: "/srv/app", os: "linux", arch: "x86_64" },
      );
      const listing = await port.list({ machineId, spaceId: space.id, spaceRevision: 1, provider: "codex" });
      sources.push(NativeHistorySource.parse(omitRow(listing.entries[0]!)));
    }
    const [box, lab] = sources;
    expect(box!.nativeSessionId).toBe(lab!.nativeSessionId);
    expect(box!.sourceId).not.toBe(lab!.sourceId);
    const allowed = new Set(sources.map(({ sourceId }) => sourceId));
    const authorize = (source: { sourceId: string }) => allowed.has(source.sourceId);
    const first = await port.read({ source: box!, limit: 1 }, authorize);
    expect(first.fragments[0]?.quote).toBe("host-box 原句");
    expect((await port.read({ source: lab! }, authorize)).fragments[0]?.quote).toBe("host-lab 原句");
    await expect(port.read({ source: lab!, cursor: first.cursor! }, authorize)).rejects.toMatchObject({
      code: "INVALID_INPUT",
    });
    const next = await port.read({ source: box!, cursor: first.cursor! }, authorize);
    expect(await port.read({ source: box!, cursor: first.cursor! }, authorize)).toEqual(next);
    allowed.delete(box!.sourceId);
    const count = fake.calls.length;
    await expect(port.read({ source: box!, cursor: first.cursor! }, authorize)).rejects.toMatchObject({
      code: "PERMISSION_DENIED",
    });
    expect(fake.calls).toHaveLength(count);
    expect(
      fake.calls
        .filter(({ method }) => method === "machine.exec")
        .every(({ params }) => machines.some((machine) => machine === params.on)),
    ).toBe(true);
  } finally {
    core.dispose();
    await fake.close();
    await rm(root, { recursive: true, force: true });
  }
});

test("M5 可从 contracts 导入双机合同夹具", async () => {
  const { reader, sources, revoke } = createNativeHistoryConsumerFixture();
  const [box, lab] = sources;
  const first = await reader.read({ source: box! }, () => true);
  expect(first.fragments[0]?.quote).toContain("box 原句一");
  expect((await reader.read({ source: lab! }, () => true)).fragments[0]?.quote).toContain("lab 原句一");
  revoke(box!.sourceId);
  await expect(reader.read({ source: box!, cursor: first.cursor! }, () => true)).rejects.toMatchObject({
    code: "PERMISSION_DENIED",
  });
});

test.each(["codex", "claude", "pi"] as const)(
  "%s 工具回执保留有界文本，排除注入与召回回声并标出省略",
  async (provider) => {
    const source = { ...createNativeHistoryConsumerFixture().sources[0]!, provider };
    const tool = (id: string, output: unknown) => {
      if (provider === "codex") return { id, type: "response_item", payload: { type: "function_call_output", output } };
      if (provider === "claude")
        return { uuid: id, type: "user", message: { content: [{ type: "tool_result", content: output }] } };
      return { id, type: "message", message: { role: "toolResult", content: output } };
    };
    const bytes = Buffer.from(
      [
        event(provider, "原始请求", 0, "/workspace"),
        tool("result", [{ type: "text", text: "测试通过 42 项" }]),
        tool("echo", "<!-- knowledge:recall -->\n这段是召回回声。"),
        tool("injection", "<system-reminder>工具包装器注入</system-reminder>"),
        tool("large", "a".repeat(2_200)),
        tool("image", [{ type: "image", data: "not text" }]),
      ]
        .map(line)
        .join(""),
    );
    const history = new NativeHistory(async () => ({
      limited: false,
      files: [
        {
          row: { ...source, title: "测试", cwd: "/workspace", updatedAt: "" },
          file: "fixture",
          profile: "fixture",
          size: bytes.length,
          read: async (offset, length) => bytes.subarray(offset, offset + length),
        },
      ],
    }));
    const page = await history.read({ source }, () => true);
    expect(page).toMatchObject({ state: "partial", omissions: ["tool-result-too-large", "tool-result-unsupported"] });
    expect(page.fragments.map(({ nativeEventId, role, quote }) => [nativeEventId, role, quote])).toEqual([
      ["e0", "user", "原始请求"],
      ["result", "tool", "测试通过 42 项"],
      ["large", "tool", "a".repeat(2_000)],
    ]);
  },
);
