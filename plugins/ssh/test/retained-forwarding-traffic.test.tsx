// @vitest-environment jsdom
import { CrossfadeSwitch } from "@huhu/ui";
import { createRequire } from "node:module";
import { URL as FileURL } from "node:url";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ForwardingPanel } from "../src/ui/ForwardingPanel.js";

const { createRoot } = createRequire(new FileURL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/client",
) as { createRoot(container: Element): { render(node: ReactNode): void; unmount(): void } };
const rules = vi.fn<() => Promise<unknown>>();
const runs = vi.fn<() => Promise<unknown>>();
const call = vi.fn();
const engine = { call, vaultId: "fixture" };
const queryClient = {};
let activeRun: boolean;
let subscribed: ((event: { type: string; payload: { kind: string } }) => void) | undefined;
vi.mock("@huhu/workbench", () => ({
  useEngine: () => engine,
  useQueryClient: () => queryClient,
  refreshCapabilityRead: async (_client: object, _vault: string, capability: string) =>
    capability === "ssh.forwarding.rules.list" ? rules() : runs(),
  useCapability: (name: string) =>
    name === "ssh.forwarding.rules.list"
      ? { data: [], refetch: rules }
      : { data: activeRun ? [{ state: "running" }] : [], refetch: runs },
  useEngineEvents: (receive: typeof subscribed) => {
    subscribed = receive;
  },
  useWorkbenchTimeZone: () => ({ zone: "UTC" }),
}));
let root: ReturnType<typeof createRoot>;
let el: HTMLDivElement;
let hidden: boolean;
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  hidden = false;
  activeRun = true;
  vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
  rules.mockReset().mockResolvedValue({});
  runs.mockReset().mockResolvedValue({});
  call.mockReset();
  el = document.createElement("div");
  document.body.append(el);
  root = createRoot(el);
});
afterEach(async () => {
  await act(() => root.unmount());
  el.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
const draw = (shown: boolean, pane = "tunnels") =>
  act(async () => {
    const tunnels = <ForwardingPanel hosts={[]} onReview={() => {}} shown={shown} />;
    root.render(
      <CrossfadeSwitch
        mode="instant"
        activeKey={pane}
        panes={[
          { key: "tunnels", node: tunnels },
          { key: "other", node: null },
        ]}
      />,
    );
  });
const advance = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
const pageHidden = (value: boolean) =>
  act(async () => {
    hidden = value;
    document.dispatchEvent(new Event("visibilitychange"));
  });
const changed = (kind: string) =>
  act(async () => {
    subscribed?.({ type: "entity.changed", payload: { kind } });
  });

test("running tunnel traffic is sampled only in the visible SSH tab, pane and document", async () => {
  await draw(false);
  await advance(2500);
  await changed("ssh-forward-run");
  expect(runs).not.toHaveBeenCalled();
  await draw(true);
  expect(runs).toHaveBeenCalledTimes(1);
  await advance(999);
  expect(runs).toHaveBeenCalledTimes(1);
  await advance(1);
  expect(runs).toHaveBeenCalledTimes(2);
  await draw(true, "other");
  await advance(3000);
  await changed("ssh-forward");
  expect(runs).toHaveBeenCalledTimes(2);
  expect(rules).toHaveBeenCalledTimes(1);
  await draw(true);
  expect(runs).toHaveBeenCalledTimes(3);
  await pageHidden(true);
  await advance(3000);
  expect(runs).toHaveBeenCalledTimes(3);
  await pageHidden(false);
  expect(runs).toHaveBeenCalledTimes(4);
  await draw(false);
  await changed("ssh-forward-run");
  expect(runs).toHaveBeenCalledTimes(4);
  expect(call).not.toHaveBeenCalled();
});

test("one slow traffic read does not overlap itself or restart a timer after hiding", async () => {
  let finish!: () => void;
  runs.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  await draw(true);
  await advance(1000);
  expect(runs).toHaveBeenCalledTimes(1);
  await advance(3000);
  expect(runs).toHaveBeenCalledTimes(1);
  await draw(false);
  await act(async () => finish());
  await advance(3000);
  expect(runs).toHaveBeenCalledTimes(1);
  activeRun = false;
  await draw(true);
  expect(runs).toHaveBeenCalledTimes(2);
  await advance(3000);
  expect(runs).toHaveBeenCalledTimes(2);
  await changed("ssh-forward-run");
  expect(runs).toHaveBeenCalledTimes(3);
  expect(call).not.toHaveBeenCalled();
});
