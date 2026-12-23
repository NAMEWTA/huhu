// @vitest-environment jsdom
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { MotionProvider } from "@huhu/ui";
import { act, type ReactNode } from "react";
import { expect, test, vi } from "vitest";
import { SshHostGrants } from "./SshHostGrants.js";

const { createRoot } = createRequire(new FileURL("../../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as {
  createRoot(container: Element): { render(node: ReactNode): void; unmount(): void };
};
const fixture = vi.hoisted(() => ({ zone: "Asia/Taipei", call: vi.fn() }));
vi.mock("../engine-client/react.js", () => ({
  useEngine: () => ({ vaultId: "grant-test", call: fixture.call }),
  useQueryClient: () => ({}),
  useCapability: (name: string) => ({
    data: name === "settings.get" ? { dateTime: { zone: fixture.zone } } : [],
    isSuccess: true,
  }),
}));

test("切换库区只改变失效时刻的显示，跨过授权边界时自动收回管理范围", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-16T23:59:59.999Z"));
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  const grant = { subject: "cli" as const, expiresOn: "2026-12-16" };
  const policy = {
    state: "ready" as const,
    revision: 1,
    choices: {},
    resources: { "ssh.management": [grant], "ssh.hosts": ["host-1"] },
  };
  const render = () =>
    act(async () =>
      root.render(
        <MotionProvider preference="reduced">
          <SshHostGrants policy={policy} desktop writable={false} tokens={[]} />
        </MotionProvider>,
      ),
    );
  try {
    await render();
    expect(container.querySelector("details")).toBeNull();
    expect(container.textContent).toContain("2026年12月17日 08:00 失效");
    expect(container.textContent).toContain("Vault 中的 SSH 主机");
    fixture.zone = "America/New_York";
    await render();
    expect(container.textContent).toContain("2026年12月16日 19:00 失效");
    expect(container.textContent).not.toContain("08:00");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(container.textContent).toContain("不可管理，授权已到期");
    expect(container.textContent).toContain("1 台已选主机");
    expect(grant.expiresOn).toBe("2026-12-16");
    expect(fixture.call).not.toHaveBeenCalled();
  } finally {
    await act(() => root.unmount());
    container.remove();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
