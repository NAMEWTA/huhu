// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { MotionProvider } from "@huhu/ui";
import { EngineClient, EngineProvider, queryKey, useCapability, useQueryClient } from "@huhu/workbench";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { ForwardRule, ForwardRun } from "../src/shared/forwarding.js";
import { ForwardingPanel } from "../src/ui/ForwardingPanel.js";
import type { Host } from "../src/ui/host-record.js";
import { SshModule } from "../src/ui/SshModule.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as { createRoot(container: Element): { render(node: ReactNode): void; unmount(): void } };

const RULES = "ssh.forwarding.rules.list",
  RUNS = "ssh.forwarding.runs.list";
const host: Host = {
  id: "host",
  name: "回环",
  revision: "host-v1",
  host: "127.0.0.1",
  user: "fixture",
  port: 22,
  tags: [],
  jumpHostIds: [],
  auth: { kind: "agent", source: "ssh" },
  authState: {},
  configured: true,
};
const rule: ForwardRule = {
  id: "11111111-1111-4111-8111-111111111111",
  revision: "22222222-2222-4222-8222-222222222222",
  name: "当前规则",
  hostId: host.id,
  mode: "local",
  listenPort: 43190,
  resume: false,
  target: { host: "127.0.0.1", port: 5173 },
  boundTarget: "0".repeat(64),
};
const run = (state: ForwardRun["state"]): ForwardRun => ({
  id: "33333333-3333-4333-8333-333333333333",
  ruleId: rule.id,
  revision: rule.revision,
  state,
  active: 0,
  accepted: 0,
  uploaded: 0,
  downloaded: 0,
});
function deferred() {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { promise, release };
}
class Socket {
  static all: Socket[] = [];
  onopen?: () => void;
  onclose?: () => void;
  onmessage?: (message: { data: string }) => void;
  constructor(readonly url: string) {
    Socket.all.push(this);
  }
  send(type: string, vaultId: string, seq: number, payload: object = {}) {
    this.onmessage?.({
      data: JSON.stringify({
        id: "fixture-" + seq,
        at: "2026-12-25T00:00:00.000Z",
        type,
        epoch: "fixture-epoch",
        seq,
        vaultId,
        payload,
      }),
    });
  }
  close() {
    this.onclose?.();
  }
}
type Request = {
  capability: string;
  idempotencyKey?: string;
  intentKey?: string;
  input?: unknown;
  signal?: AbortSignal;
};
function fixture(vaultId: string, state: ForwardRun["state"] = "stopped") {
  const requests: Request[] = [];
  const server = {
    state,
    seq: 1,
    name: rule.name,
    pending: undefined as Promise<void> | undefined,
    pendingRules: undefined as Promise<void> | undefined,
    traffic: undefined as
      | Partial<Pick<ForwardRun, "listener" | "active" | "accepted" | "uploaded" | "downloaded">>
      | undefined,
  };
  const client = new EngineClient(
    {
      baseUrl: "http://fixture.test",
      vaultId,
      host: { kind: "desktop", token: "fixture" },
    },
    async (_url, init) => {
      const body = init?.body ? (JSON.parse(String(init.body)) as Request) : undefined;
      if (!body) return new Response(JSON.stringify({ ok: true, data: [] }));
      requests.push({ ...body, ...(init?.signal && { signal: init.signal }) });
      const mark = server.seq,
        snapshot = { ...run(server.state), ...server.traffic },
        savedRule = { ...rule, name: server.name };
      let data: unknown = [];
      if (body.capability === RUNS) {
        const waiting = server.pending;
        server.pending = undefined;
        if (waiting) await waiting;
        data = [snapshot];
      } else if (body.capability === RULES) {
        const waiting = server.pendingRules;
        server.pendingRules = undefined;
        if (waiting) await waiting;
        data = [savedRule];
      } else if (body.capability === "settings.get") data = { dateTime: { zone: "UTC" } };
      else if (body.capability === "ssh.hosts.list") data = [host];
      else if (body.capability === "ssh.hosts.directory")
        data = {
          version: "v1",
          sort: "manual",
          groups: [],
          hosts: [
            {
              hostId: host.id,
              name: host.name,
              host: host.host,
              port: host.port,
              user: host.user,
              tags: [],
              groupId: null,
              pinned: false,
            },
          ],
        };
      return new Response(JSON.stringify({ ok: true, data }), {
        headers: { "x-huhu-event-epoch": "fixture-epoch", "x-huhu-event-seq": String(mark) },
      });
    },
  );
  return {
    client,
    server,
    requests,
    runs: () => requests.filter(({ capability }) => capability === RUNS),
    rules: () => requests.filter(({ capability }) => capability === RULES),
    assertNoWrite() {
      expect(
        requests.every(({ idempotencyKey, intentKey }) => idempotencyKey === undefined && intentKey === undefined),
      ).toBe(true);
      expect(
        requests
          .filter(({ capability }) => capability.startsWith("ssh.forwarding."))
          .every(({ capability }) => capability === RUNS || capability === RULES),
      ).toBe(true);
    },
  };
}
type Fixture = ReturnType<typeof fixture>;
let root: ReturnType<typeof createRoot>;
let element: HTMLDivElement;
let cache: ReturnType<typeof useQueryClient>;
const noop = () => {};
function CacheProbe() {
  cache = useQueryClient();
  return null;
}
function Mirror() {
  const reads = useCapability<ForwardRun[]>(RUNS, {});
  return (
    <>
      <output data-testid="mirror-state">{reads.data?.[0]?.state}</output>
      <button data-testid="mirror-refresh" onClick={() => void reads.refetch()}>
        读取
      </button>
    </>
  );
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("WebSocket", Socket);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("matchMedia", () => Object.assign(new EventTarget(), { matches: false }));
  vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
  Socket.all = [];
  element = document.createElement("div");
  document.body.append(element);
  root = createRoot(element);
});
afterEach(async () => {
  await act(() => root.unmount());
  element.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
const tick = (ms = 20) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
async function draw(f: Fixture, node: ReactNode) {
  await act(async () =>
    root.render(
      <EngineProvider client={f.client}>
        <MotionProvider preference="reduced">
          <CacheProbe />
          {node}
        </MotionProvider>
      </EngineProvider>,
    ),
  );
  await tick();
}
async function hello(f: Fixture) {
  const socket = Socket.all.at(-1)!;
  await act(async () => {
    socket.onopen?.();
    socket.send("hello", f.client.vaultId, f.server.seq);
    await vi.advanceTimersByTimeAsync(20);
  });
  return socket;
}
const panel = (shown: boolean) => <ForwardingPanel hosts={[host]} shown={shown} onReview={noop} />;
const status = () => element.querySelector('[data-testid="ssh-forward-rule"] [role="status"]')?.textContent;
async function change(f: Fixture, socket: Socket, kind = "ssh-forward-run") {
  f.server.seq++;
  await act(async () => {
    socket.send("entity.changed", f.client.vaultId, f.server.seq, {
      kind,
      id: kind === "ssh-forward" ? rule.id : run("stopped").id,
      op: "updated",
    });
    await vi.advanceTimersByTimeAsync(20);
  });
}
async function finish(gate: ReturnType<typeof deferred>) {
  await act(async () => {
    gate.release();
    await vi.advanceTimersByTimeAsync(20);
  });
}

test.each(["event", "return"] as const)(
  "real forwarding query %s refresh follows a stale stopped response and publishes the current result once",
  async (mode) => {
    const f = fixture("vault-first");
    await draw(f, panel(true));
    const socket = await hello(f);
    expect(status()).toBe("已停止");
    const baseline = f.runs().length;
    const gate = deferred();
    f.server.pending = gate.promise;
    await change(f, socket);
    expect(f.runs()).toHaveLength(baseline + 1);
    f.server.state = "running";
    if (mode === "return") await draw(f, panel(false));
    await change(f, socket, "ssh-forward");
    await change(f, socket);
    if (mode === "return") await draw(f, panel(true));
    expect(f.runs()).toHaveLength(baseline + 1);
    await finish(gate);
    expect(f.runs()).toHaveLength(baseline + 2);
    expect(status()).toBe("监听中");
    f.assertNoWrite();
  },
);

test("a later rule event during the rule-list read is not lost or converted into a tunnel mutation", async () => {
  const f = fixture("vault-rules");
  await draw(f, panel(true));
  const socket = await hello(f);
  const baseline = f.rules().length;
  const gate = deferred();
  f.server.pendingRules = gate.promise;
  await change(f, socket, "ssh-forward");
  expect(f.rules()).toHaveLength(baseline + 1);
  f.server.name = "已更新规则";
  await change(f, socket, "ssh-forward");
  expect(f.rules()).toHaveLength(baseline + 1);
  await finish(gate);
  expect(f.rules()).toHaveLength(baseline + 2);
  expect(element.querySelector('[data-testid="ssh-forward-rule"] strong')?.textContent).toBe("已更新规则");
  f.assertNoWrite();
});

test("hiding the forwarding visit retires its queued refresh without cancelling another active observer", async () => {
  const f = fixture("vault-mirror");
  const view = (shown: boolean) => (
    <>
      {panel(shown)}
      <Mirror />
    </>
  );
  await draw(f, view(true));
  const socket = await hello(f);
  const baseline = f.runs().length;
  const gate = deferred();
  f.server.pending = gate.promise;
  await change(f, socket);
  const old = f.runs().at(-1)!;
  expect(f.runs()).toHaveLength(baseline + 1);
  f.server.state = "running";
  await change(f, socket);
  await draw(f, view(false));
  expect(old.signal?.aborted).toBe(false);
  await finish(gate);
  await tick(1200);
  expect(f.runs()).toHaveLength(baseline + 1);
  expect(element.querySelector('[data-testid="mirror-state"]')?.textContent).toBe("stopped");
  await act(async () => {
    element.querySelector<HTMLButtonElement>('[data-testid="mirror-refresh"]')!.click();
  });
  await tick();
  expect(f.runs()).toHaveLength(baseline + 2);
  expect(element.querySelector('[data-testid="mirror-state"]')?.textContent).toBe("running");
  f.assertNoWrite();
});

test("a retired forwarding query cannot issue a fresh read or publish into the next EngineProvider vault", async () => {
  const old = fixture("vault-old"),
    next = fixture("vault-next", "stopped");
  await draw(old, panel(true));
  const socket = await hello(old);
  const base = old.runs().length;
  const gate = deferred();
  old.server.pending = gate.promise;
  await change(old, socket);
  old.server.state = "running";
  await change(old, socket);
  expect(old.runs()).toHaveLength(base + 1);
  await draw(next, panel(true));
  await hello(next);
  const current = next.runs().length;
  await finish(gate);
  await tick(1200);
  expect(old.runs()).toHaveLength(base + 1);
  expect(next.runs()).toHaveLength(current);
  expect(status()).toBe("已停止");
  old.assertNoWrite();
  next.assertNoWrite();
});

test("returning from retained forwarding settings leaves only the actual host view enabled", async () => {
  const f = fixture("vault-settings", "running");
  await draw(f, <SshModule />);
  await hello(f);
  const click = async (name: string, scope: ParentNode = element) => {
    const target = [...scope.querySelectorAll<HTMLButtonElement>("button")].find(
      (button) => button.textContent?.trim() === name && !button.closest("[hidden]"),
    );
    expect(target, name).toBeDefined();
    await act(() => target!.click());
    await tick();
  };
  const activeReads = () =>
    cache
      .getQueryCache()
      .find({ queryKey: queryKey(f.client.vaultId, RUNS), exact: true })
      ?.observers.filter(({ options }) => options.enabled !== false).length;
  await click("设置");
  await click("监控与工作区模板");
  await click("隧道恢复");
  const settings = element.querySelector<HTMLElement>('section[aria-label="SSH 设置"]')!;
  const retained = settings.querySelector('[data-testid="ssh-forwarding"]');
  expect(retained).not.toBeNull();
  expect(activeReads()).toBe(1);
  await click("返回主机", settings);
  expect(settings.hidden).toBe(true);
  expect(settings.querySelector('[data-testid="ssh-forwarding"]')).toBe(retained);
  expect(activeReads()).toBe(1);
  await click("设置");
  expect(settings.hidden).toBe(false);
  expect(settings.querySelector('[data-testid="ssh-forwarding"]')).toBe(retained);
  expect(activeReads()).toBe(1);
  await draw(f, <SshModule active={false} />);
  const baseline = f.runs().length,
    ruleBase = f.rules().length;
  expect(activeReads()).toBe(0);
  await tick(2500);
  expect(f.runs()).toHaveLength(baseline);
  expect(f.rules()).toHaveLength(ruleBase);
  f.assertNoWrite();
});

test("real retained forwarding reads keep precise byte counts until the next authoritative visible snapshot", async () => {
  const f = fixture("vault-traffic", "running");
  f.server.traffic = {
    listener: { device: "local", host: "127.0.0.1", port: 43190 },
    active: 1,
    accepted: 1,
    uploaded: 1536,
    downloaded: 7,
  };
  await draw(f, panel(true));
  const socket = await hello(f);
  const row = () => element.querySelector('[data-testid="ssh-forward-rule"]')!;
  const exact = (direction: "uploaded" | "downloaded") =>
    row().querySelector(`[data-testid="ssh-forward-${direction}"]`)?.getAttribute("title");
  expect(row().textContent).toContain("1.5 KB");
  expect(exact("uploaded")).toBe("1536 B");
  expect(exact("downloaded")).toBe("7 B");
  const current = row();
  await draw(f, panel(false));
  const before = f.runs().length;
  f.server.traffic = { ...f.server.traffic, uploaded: 3 * 1024 ** 2, downloaded: 0 };
  await change(f, socket);
  await tick(2200);
  expect(f.runs()).toHaveLength(before);
  expect(exact("uploaded")).toBe("1536 B");
  expect(exact("downloaded")).toBe("7 B");
  await draw(f, panel(true));
  expect(row()).toBe(current);
  expect(f.runs().length).toBeGreaterThan(before);
  expect(row().textContent).toContain("3.0 MB");
  expect(exact("uploaded")).toBe("3145728 B");
  expect(exact("downloaded")).toBe("0 B");
  expect(row().querySelector("[role='status']")?.textContent).toBe("监听中");
  f.assertNoWrite();
});
