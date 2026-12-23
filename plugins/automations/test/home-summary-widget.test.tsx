import { createRequire } from "node:module";
import { expect, test, vi } from "vitest";
import type { ReactNode } from "react";
import { open, first, second } from "./plan-runtime-fixture.js";
import { AutomationHomeWidget } from "../src/ui/AutomationHomeWidget.js";
import { automationSummaryWidget } from "../src/shared/home-widget.js";

const { renderToStaticMarkup } = createRequire(new URL("../../../apps/desktop/package.json", import.meta.url))(
  "react-dom/server",
) as { renderToStaticMarkup(node: ReactNode): string };
const query = vi.hoisted(() => ({ name: "", vaultId: "", data: undefined as unknown }));
vi.mock("@huhu/workbench", async (original) => {
  const actual = await original<typeof import("@huhu/workbench")>();
  return {
    ...actual,
    useEngine: () => ({ vaultId: query.vaultId }),
    useWorkbenchTimeZone: () => ({ zone: "UTC" }),
    useCapability: (name: string) => {
      query.name = name;
      return { data: query.data, isPending: query.data === undefined, isError: false };
    },
  };
});

test("首页消费真实工作台聚合投影，下一计划与手动暂停状态来自同一 Vault", async () => {
  const app = await open();
  query.vaultId = app.vault.id;
  const render = () => renderToStaticMarkup(<AutomationHomeWidget onNavigate={() => {}} />);
  render();
  expect(automationSummaryWidget.capabilities).toContainEqual({ name: query.name, required: true });
  expect(query.name).toBe("automations.plans.summary");
  const refresh = async () => {
    query.data = await app.call(query.name.slice("automations.plans.".length), {});
    return render();
  };
  const firstPlan = await app.create({ kind: "once", at: "2026-12-07T08:00:00.000Z" }, first);
  await app.create({ kind: "once", at: "2026-12-08T08:00:00.000Z" }, second);
  const visible = await refresh();
  expect(query.data).toMatchObject({ enabled: 2, blocked: 0, next: { planId: firstPlan.planId } });
  expect(visible).toContain("已启用 2 条计划");
  expect(visible).toContain(firstPlan.nextAt);
  await app.gate.set(true, app.gate.view().revision, new AbortController().signal);
  expect(await refresh()).toContain("暂无待执行的计划");
  expect(query.data).toMatchObject({ enabled: 2, next: null });
  expect(app.callbacks.execute).not.toHaveBeenCalled();
});
