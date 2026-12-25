// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { expect, test, vi } from "vitest";
import { type ToolAccessSnapshot } from "@huhu/contracts";
import { EngineClient } from "../src/engine-client/client.js";
import { SshHostGrants } from "../src/gateway/SshHostGrants.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as { createRoot(container: Element): { render(node: ReactNode): void; unmount(): void } };

let engine: EngineClient;
const refresh = vi.fn(async () => undefined);
vi.mock("../src/engine-client/react.js", () => ({
  useEngine: () => engine,
  useQueryClient: () => ({ invalidateQueries: refresh }),
  useCapability: () => ({
    isSuccess: true,
    data: [
      {
        id: "host-fixture",
        name: "合成主机",
        host: "fixture.invalid",
        user: "fixture",
        port: 22,
        auth: { source: "ssh" },
      },
    ],
  }),
}));

const policy: ToolAccessSnapshot = {
  state: "ready",
  revision: 4,
  choices: {},
  resources: { "knowledge.scopes": ["scope-fixture"] },
};

test.each([
  "confirmed",
  "refresh-rejected",
  "changed",
  "changed-unrelated",
  "read-lost",
  "write-unknown",
  "conflict",
] as const)("SSH 本机授权单次写入及真实读回 %s", async (mode) => {
  refresh.mockReset();
  if (mode === "refresh-rejected") refresh.mockRejectedValueOnce(Error("synthetic cache refresh failed"));
  else refresh.mockResolvedValue(undefined);
  const observed: { capability: string; input: unknown }[] = [];
  const request = vi.fn(async (_url: RequestInfo | URL, opts?: RequestInit) => {
    const body = JSON.parse(String(opts?.body));
    observed.push({ capability: body.capability, input: body.input });
    if (body.capability === "gateway.policy.preview") {
      if (mode === "conflict")
        return Response.json({
          ok: false,
          error: { code: "VERSION_CONFLICT", message: "合成策略变化", retryable: false },
        });
      expect(body.input).toEqual({ expectedRevision: 4, resources: { "ssh.hosts": ["host-fixture"] } });
      return Response.json({ ok: true, data: { revision: 4, catalogRevision: "fixture-catalog", targets: [] } });
    }
    if (body.capability === "gateway.policy.update") {
      expect(body.input).toEqual({
        expectedRevision: 4,
        catalogRevision: "fixture-catalog",
        resources: { "ssh.hosts": ["host-fixture"] },
      });
      if (mode === "write-unknown")
        return Response.json({
          ok: false,
          error: {
            code: "INTERNAL",
            message: "合成回执丢失",
            retryable: true,
            details: { outcome: "unknown" },
          },
        });
      return Response.json({ ok: true, data: { revision: 5, changed: true } });
    }
    if (body.capability === "gateway.get") {
      if (mode === "read-lost") throw Error("synthetic read unavailable");
      return Response.json({
        ok: true,
        data: {
          toolAccess: {
            state: "ready",
            revision: mode === "changed" || mode === "changed-unrelated" ? 6 : 5,
            choices: {},
            resources: {
              "knowledge.scopes": mode === "changed-unrelated" ? ["scope-new-fixture"] : ["scope-fixture"],
              "ssh.hosts": mode === "changed" ? [] : ["host-fixture"],
            },
          },
        },
      });
    }
    throw Error("unexpected synthetic request");
  });
  engine = new EngineClient(
    { baseUrl: "http://localhost", vaultId: "ssh-receipt-fixture", host: { kind: "desktop", token: "fixture" } },
    request,
  );
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    await act(async () => root.render(<SshHostGrants policy={policy} writable desktop={false} tokens={[]} />));
    const check = host.querySelector<HTMLInputElement>('input[name="ssh.hosts"]')!;
    await act(async () => check.click());
    const save = Array.from(host.querySelectorAll<HTMLButtonElement>("button")).find(
      (button) => button.textContent?.trim() === "保存主机授权",
    )!;
    expect(save.disabled).toBe(false);
    await act(async () => save.click());
    const capabilities = observed.map(({ capability }) => capability);
    const success = host.querySelector('[role="status"]')?.textContent ?? "";
    const error = host.querySelector('[role="alert"]')?.textContent ?? "";
    if (mode === "conflict") {
      expect(capabilities).toEqual(["gateway.policy.preview"]);
      expect(success).not.toContain("已保存 SSH 主机授权");
      expect(error).toContain("授权策略已变化");
    } else if (mode === "write-unknown") {
      expect(capabilities).toEqual(["gateway.policy.preview", "gateway.policy.update"]);
      expect(success).not.toContain("已保存 SSH 主机授权");
      expect(error).toContain("结果未知");
      expect(save.disabled).toBe(true);
    } else {
      expect(capabilities).toEqual(["gateway.policy.preview", "gateway.policy.update", "gateway.get"]);
      expect(observed[2]?.input).toEqual({});
      if (mode === "confirmed" || mode === "refresh-rejected") {
        expect(success).toContain("已保存 SSH 主机授权");
        expect(error).toBe("");
      } else {
        expect(success).not.toContain("已保存 SSH 主机授权");
        expect(error).toContain("尚未核实");
        expect(save.disabled).toBe(true);
      }
    }
    expect(refresh).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

test("SSH 保存真实读回迟到时，不给已经切换的 Engine 冒领授权成功", async () => {
  refresh.mockReset();
  refresh.mockResolvedValue(undefined);
  let finishRead!: (response: Response) => void;
  const request = vi.fn(async (_url: RequestInfo | URL, opts?: RequestInit) => {
    const { capability } = JSON.parse(String(opts?.body));
    if (capability === "gateway.policy.preview")
      return Response.json({ ok: true, data: { revision: 4, catalogRevision: "fixture-catalog", targets: [] } });
    if (capability === "gateway.policy.update")
      return Response.json({ ok: true, data: { revision: 5, changed: true } });
    if (capability === "gateway.get")
      return new Promise<Response>((resolve) => {
        finishRead = resolve;
      });
    throw Error("unexpected synthetic request");
  });
  const endpoint = {
    baseUrl: "http://localhost",
    vaultId: "ssh-receipt-old",
    host: { kind: "desktop" as const, token: "fixture" },
  };
  engine = new EngineClient(endpoint, request);
  const next = vi.fn<typeof fetch>();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const mount = () =>
    act(async () => root.render(<SshHostGrants policy={policy} writable desktop={false} tokens={[]} />));
  try {
    await mount();
    await act(async () => host.querySelector<HTMLInputElement>('input[name="ssh.hosts"]')!.click());
    const save = () =>
      Array.from(host.querySelectorAll<HTMLButtonElement>("button")).find(
        (button) => button.textContent?.trim() === "保存主机授权",
      )!;
    await act(async () => save().click());
    expect(request).toHaveBeenCalledTimes(3);
    expect(host.querySelector('[role="status"]')?.textContent ?? "").not.toContain("已保存 SSH 主机授权");
    engine = new EngineClient({ ...endpoint, vaultId: "ssh-receipt-new" }, next);
    await mount();
    await act(async () =>
      finishRead(
        Response.json({
          ok: true,
          data: {
            toolAccess: {
              state: "ready",
              revision: 5,
              choices: {},
              resources: { "knowledge.scopes": ["scope-fixture"], "ssh.hosts": ["host-fixture"] },
            },
          },
        }),
      ),
    );
    expect(next).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
    expect(host.querySelector('[role="status"]')?.textContent ?? "").not.toContain("已保存 SSH 主机授权");
    expect(host.querySelector<HTMLInputElement>('input[name="ssh.hosts"]')?.checked).toBe(false);
    expect(save().disabled).toBe(true);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

test("同一 Engine 表单卸载重挂：只保留原已受理操作的最终读回，不重复写或冒领后来策略", async () => {
  refresh.mockReset();
  refresh.mockResolvedValue(undefined);
  let finishRead!: (response: Response) => void;
  const observed: string[] = [];
  const request = vi.fn(async (_url: RequestInfo | URL, opts?: RequestInit) => {
    const { capability, input } = JSON.parse(String(opts?.body));
    observed.push(capability);
    if (capability === "gateway.policy.preview") {
      expect(input).toEqual({ expectedRevision: 4, resources: { "ssh.hosts": ["host-fixture"] } });
      return Response.json({ ok: true, data: { revision: 4, catalogRevision: "fixture-catalog", targets: [] } });
    }
    if (capability === "gateway.policy.update") {
      expect(input).toEqual({
        expectedRevision: 4,
        catalogRevision: "fixture-catalog",
        resources: { "ssh.hosts": ["host-fixture"] },
      });
      return Response.json({ ok: true, data: { revision: 5, changed: true } });
    }
    if (capability === "gateway.get") {
      expect(input).toEqual({});
      return new Promise<Response>((resolve) => {
        finishRead = resolve;
      });
    }
    throw Error("unexpected synthetic request");
  });
  engine = new EngineClient(
    { baseUrl: "http://localhost", vaultId: "same-session-fixture", host: { kind: "desktop", token: "fixture" } },
    request,
  );
  const confirmed: ToolAccessSnapshot = {
    state: "ready",
    revision: 5,
    choices: {},
    resources: { "knowledge.scopes": ["scope-fixture"], "ssh.hosts": ["host-fixture"] },
  };
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const mount = (value: ToolAccessSnapshot, writable = true) =>
    act(async () => root.render(<SshHostGrants policy={value} writable={writable} desktop={false} tokens={[]} />));
  const unmountForm = () => act(async () => root.render(null));
  const save = () =>
    [...host.querySelectorAll<HTMLButtonElement>("button")].find(
      (button) => button.textContent?.trim() === "保存主机授权",
    )!;
  const status = () => host.querySelector('[role="status"]')?.textContent ?? "";
  try {
    await mount(policy);
    await act(async () => host.querySelector<HTMLInputElement>('input[name="ssh.hosts"]')!.click());
    await act(async () => save().click());
    expect(observed).toEqual(["gateway.policy.preview", "gateway.policy.update", "gateway.get"]);
    expect(status()).not.toContain("已保存 SSH 主机授权");
    await unmountForm();
    await mount(confirmed);
    // The owner has a write receipt but the original authorized verification
    // is still pending. A new view must not discard/replay that operation.
    expect(host.querySelector<HTMLFieldSetElement>("fieldset")?.disabled).toBe(true);
    expect(save().disabled).toBe(true);
    expect(status()).not.toContain("已保存 SSH 主机授权");
    await act(async () => finishRead(Response.json({ ok: true, data: { toolAccess: confirmed } })));
    expect(observed).toEqual(["gateway.policy.preview", "gateway.policy.update", "gateway.get"]);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(status()).toContain("已保存 SSH 主机授权");
    expect(host.querySelector<HTMLFieldSetElement>("fieldset")?.disabled).toBe(false);
    await unmountForm();
    await mount(confirmed);
    expect(status()).toContain("已保存 SSH 主机授权");
    await mount(confirmed, false);
    expect(status()).not.toContain("已保存 SSH 主机授权");
    await mount({
      ...confirmed,
      revision: 6,
      resources: { "knowledge.scopes": ["scope-fixture"], "ssh.hosts": [] },
    });
    expect(status()).not.toContain("已保存 SSH 主机授权");
    await unmountForm();
    await mount(confirmed);
    // A previously invalidated result cannot return from a transient stale
    // view of the previous revision.
    expect(status()).not.toContain("已保存 SSH 主机授权");
    expect(observed).toEqual(["gateway.policy.preview", "gateway.policy.update", "gateway.get"]);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

test.each([false, true] as const)(
  "同一已受理主机授权：原查询短暂加载、迟到读回和重挂；明确撤权=%s",
  async (revoked) => {
    refresh.mockReset();
    refresh.mockResolvedValue(undefined);
    let finishRead!: (response: Response) => void;
    const observed: string[] = [];
    const request = vi.fn(async (_url: RequestInfo | URL, opts?: RequestInit) => {
      const { capability, input } = JSON.parse(String(opts?.body));
      observed.push(capability);
      if (capability === "gateway.policy.preview") {
        expect(input).toEqual({ expectedRevision: 4, resources: { "ssh.hosts": ["host-fixture"] } });
        return Response.json({ ok: true, data: { revision: 4, catalogRevision: "fixture-catalog", targets: [] } });
      }
      if (capability === "gateway.policy.update") {
        expect(input).toEqual({
          expectedRevision: 4,
          catalogRevision: "fixture-catalog",
          resources: { "ssh.hosts": ["host-fixture"] },
        });
        return Response.json({ ok: true, data: { revision: 5, changed: true } });
      }
      if (capability === "gateway.get") {
        expect(input).toEqual({});
        return new Promise<Response>((resolve) => {
          finishRead = resolve;
        });
      }
      throw Error("unexpected synthetic request");
    });
    engine = new EngineClient(
      {
        baseUrl: "http://localhost",
        vaultId: "same-session-pending-fixture",
        host: { kind: "desktop", token: "fixture" },
      },
      request,
    );
    const confirmed: ToolAccessSnapshot = {
      state: "ready",
      revision: 5,
      choices: {},
      resources: { "knowledge.scopes": ["scope-fixture"], "ssh.hosts": ["host-fixture"] },
    };
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    const mount = (value: ToolAccessSnapshot, writable: boolean, loading: boolean) => {
      // A baseline component ignores the new observation prop, making the
      // real ordinary pending lifecycle fail without changing old assertions.
      const observation = { authorizationPending: loading };
      return act(async () =>
        root.render(<SshHostGrants {...observation} policy={value} writable={writable} desktop={false} tokens={[]} />),
      );
    };
    const save = () =>
      [...host.querySelectorAll<HTMLButtonElement>("button")].find((v) => v.textContent?.trim() === "保存主机授权")!;
    const status = () => host.querySelector('[role="status"]')?.textContent ?? "";
    const sameCalls = ["gateway.policy.preview", "gateway.policy.update", "gateway.get"];
    try {
      await mount(policy, true, false);
      await act(async () => host.querySelector<HTMLInputElement>('input[name="ssh.hosts"]')!.click());
      await act(async () => save().click());
      expect(observed).toEqual(sameCalls);
      // The original policy is still ready while vault/capability readback
      // is pending. Nothing in that observation authorizes another write.
      await mount(confirmed, false, true);
      expect(host.querySelector<HTMLFieldSetElement>("fieldset")?.disabled).toBe(true);
      expect(save().disabled).toBe(true);
      expect(status()).not.toContain("已保存 SSH 主机授权");
      await act(async () => root.render(null));
      await mount(confirmed, false, true);
      expect(host.querySelector<HTMLFieldSetElement>("fieldset")?.disabled).toBe(true);
      if (revoked) await mount(confirmed, false, false);
      await act(async () =>
        finishRead(
          Response.json({
            ok: true,
            data: { toolAccess: confirmed, canManageToolPolicy: !revoked },
          }),
        ),
      );
      expect(observed).toEqual(sameCalls);
      expect(status()).not.toContain("已保存 SSH 主机授权");
      expect(save().disabled).toBe(true);
      // Restored actual authorization is not a replay; a definitive denial
      // permanently invalidates the old operation's display.
      await mount(confirmed, true, false);
      if (revoked) {
        expect(status()).not.toContain("已保存 SSH 主机授权");
        expect(refresh).not.toHaveBeenCalled();
      } else {
        expect(status()).toContain("已保存 SSH 主机授权");
        expect(refresh).toHaveBeenCalledTimes(1);
      }
      await mount(confirmed, false, false);
      expect(status()).not.toContain("已保存 SSH 主机授权");
      await mount(confirmed, true, false);
      expect(status()).not.toContain("已保存 SSH 主机授权");
      expect(observed).toEqual(sameCalls);
    } finally {
      await act(async () => root.unmount());
      host.remove();
      vi.unstubAllGlobals();
    }
  },
);
