import { resolve } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { createServer } from "vite";
import { workbenchNotoFonts } from "../../../scripts/workbench-noto-fonts.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { call, engineReady } from "../knowledge/session-slow-bridge.js";

const panels = ".shell-page-surface [data-pane]:not([data-pane] [data-pane])";
const rail = (page: Page, id: string) => page.getByTestId("rail-module-" + id);

test("A13 桌面工作台第五页淘汰最久未用页，原标签仍能重新打开", async () => {
  const desktop = await openApp({}, withPluginChoices({ notes: true, tasks: true, automations: true }));
  try {
    const { page } = desktop;
    await engineReady(page);
    await expect(page.getByTestId("home-dashboard")).toBeVisible();
    for (const id of ["tasks", "notes", "plugins", "home", "settings"]) {
      await rail(page, id).click();
      await expect(page.locator(panels + '[data-pane="' + id + '"]')).toHaveAttribute("data-layer", "active");
    }
    await expect(page.locator(panels)).toHaveCount(4);
    await expect(page.locator(panels + '[data-pane="tasks"]')).toHaveCount(0);
    const hidden = page.locator(panels + '[data-pane="notes"]');
    await expect(hidden).toHaveAttribute("inert", "");
    await expect(hidden).toHaveAttribute("aria-hidden", "true");
    await expect(hidden).toHaveCSS("content-visibility", "hidden");
    const tasks = page.getByTestId("workbench-tabs").locator('[data-strip-tab="tasks"]');
    await tasks.click();
    await expect(tasks).toHaveAttribute("aria-selected", "true");
    const pane = page.locator(panels + '[data-pane="tasks"]');
    await expect(pane).toBeVisible();
    await expect(pane).toHaveAttribute("data-layer", "active");
    await expect(rail(page, "tasks")).toHaveAttribute("aria-current", "page");
    await expect(page.locator(panels)).toHaveCount(4);
  } finally {
    await desktop.close();
  }
});

for (const mode of ["隐藏", "恢复默认", "服务端已添加但响应丢失"]) {
  test("A13 习惯先输入再预览并取消 · " + mode, async () => {
    const desktop = await openApp({});
    try {
      const { page } = desktop;
      await engineReady(page);
      const customize = page.getByTestId("home-customize");
      await customize.click();
      await page.getByRole("button", { name: "添加卡片", exact: true }).click();
      await page.getByRole("button", { name: "添加 习惯", exact: true }).click();
      await page.getByTestId("home-dashboard-save").click();
      await expect(customize).toBeVisible();
      const card = page.getByTestId("card-habits");
      const field = card.getByLabel("新习惯");
      const tile = page.locator("[data-instance-id]").filter({ has: card });
      const id = await tile.getAttribute("data-instance-id");
      const original = page.locator('[data-instance-id="' + id + '"]');
      const lost = mode === "服务端已添加但响应丢失";
      const calls: { input: unknown; idempotencyKey: string }[] = [];
      let layouts = 0;
      await page.route("**/api/v1/call", async (route) => {
        const body = route.request().postDataJSON();
        if (body.capability === "home.dashboard.update") layouts++;
        if (body.capability === "home.habits.update") {
          calls.push({ input: body.input, idempotencyKey: body.idempotencyKey });
          if (lost && calls.length === 1) {
            const accepted = await route.fetch();
            expect(await accepted.json()).toMatchObject({ ok: true });
            await accepted.dispose();
            return route.abort("failed");
          }
        }
        await route.continue();
      });
      await field.fill("散步");
      const submit = card.getByRole("button", { name: "添加", exact: true });
      if (lost) {
        await submit.click();
        await expect(card.getByRole("alert")).toBeVisible();
      }
      await customize.click();
      if (mode === "隐藏") {
        await original.getByRole("checkbox", { name: "隐藏", exact: true }).check();
        await expect(original).toBeVisible();
      } else {
        await page.getByRole("button", { name: "恢复默认布局", exact: true }).click();
        await page.getByRole("button", { name: "恢复草稿默认布局", exact: true }).click();
        await expect(original).toHaveCount(0);
      }
      await expect(card).toHaveCount(0);
      await page.getByRole("button", { name: "取消编辑", exact: true }).click();
      await expect(field).toHaveValue("散步");
      expect(layouts).toBe(0);
      expect(calls).toHaveLength(Number(lost));
      for (const target of ["settings", "plugins", "home"]) await rail(page, target).click();
      await expect(field).toHaveValue("散步");
      await submit.click();
      await expect(field).toHaveValue("");
      expect(calls[0]).toEqual({ input: { action: "add", title: "散步" }, idempotencyKey: expect.any(String) });
      expect(calls).toEqual(Array(lost ? 2 : 1).fill(calls[0]));
      const view = await call<{ habits: { title: string; id: string }[] }>(page, "home.habits.get", {});
      expect(view.habits.filter((h) => h.title === "散步")).toMatchObject([{ id: expect.any(String) }]);
    } finally {
      await desktop.close();
    }
  });
}

// Load the production shell with four independent draft owners. No test controls or private
// renderer hooks are exposed in the delivered workbench.
const fixture = `
import React,{useLayoutEffect,useState,useRef} from "react";
import {createRoot} from "react-dom/client";
import {AppShell,ContributionRegistry,createUiStore} from "@huhu/workbench";
import "@huhu/ui/styles.css";
import {installWorkbenchUiFonts} from "@huhu/ui/noto-fonts";
import "@huhu/workbench/shell.css";
const registry=new ContributionRegistry();
const audit={live:0,peak:0,log:[],terminals:{}};
const record=(id,action)=>{
  audit.log.push([id,action,audit.live]);
  sessionStorage.setItem("audit",JSON.stringify(audit));
};
const ui=createUiStore({activeModule:"home",openTabs:["home"]});
const modules=["home","one","two","three","fifth","ssh","homecli"].map((id,order)=>({
 id,order,plugin:"kernel",group:"primary",title:id,icon:<span>{order}</span>,
 component:function Draft({registerProtection}){
   const [value,setValue]=useState("");
   const draft=useRef("");
   useLayoutEffect(()=>{
     if(id==="ssh" || id==="homecli"){
       const stats=audit.terminals[id]??={opened:0,closed:0,instances:[]};
       const instance=crypto.randomUUID();
       stats.instances.push(instance);
       stats.opened++;
       record(id,"connect");
       return ()=>{stats.closed++;record(id,"disconnect")};
     }
     audit.peak=Math.max(audit.peak,++audit.live);
     record(id,"mount");
     return ()=>{audit.live--;record(id,"unmount")};
   },[]);
   useLayoutEffect(()=>registerProtection({
     isProtected:()=>draft.current.length>0,
     version:()=>draft.current,
     save:()=>{sessionStorage.setItem(id,draft.current);draft.current="";setValue("");return true},
     discard:()=>{draft.current="";setValue("");return true},
   }),[registerProtection]);
   return <input aria-label={id+" 草稿"} value={value} onChange={e=>{draft.current=e.target.value;setValue(draft.current)}}/>;
 },
}));
registry.register({modules});
void installWorkbenchUiFonts().then(()=>createRoot(document.getElementById("root")).render(<AppShell ui={ui} registry={registry} vaultName="演示库" engineState="ready"/>));
`;

test("A13 四槽受保护时取消与 Esc 精准还焦，保存释放一槽且 SSH 与 HomeCLI 保留", async ({ page }) => {
  const root = resolve(import.meta.dirname, "../../../apps/web");
  const entry = resolve(root, "a13-fixture.tsx").replaceAll("\\", "/");
  const server = await createServer({
    configFile: false,
    root,
    server: { host: "127.0.0.1", port: 0, hmr: false, open: false },
    optimizeDeps: {
      // The entry is virtual. A second discovery pass while this page is
      // loading can invalidate the React DOM chunk already sent to the browser.
      noDiscovery: true,
      include: [
        "react",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
        "react-dom",
        "react-dom/client",
        "@huhu/workbench > lucide-react",
      ],
    },
    plugins: [
      workbenchNotoFonts(resolve(root, "../..")),
      {
        name: "a13-protected-pages",
        resolveId(id) {
          if (id === "/a13-fixture.tsx") return entry;
        },
        load(id) {
          if (id === entry) return fixture;
        },
        configureServer(vite) {
          vite.middlewares.use("/a13-test", (_req, res) => {
            res.setHeader("content-type", "text/html; charset=utf-8");
            res.end(
              '<!doctype html><html lang="zh"><body><div id="root"></div><script type="module" src="/a13-fixture.tsx"></script></body></html>',
            );
          });
        },
      },
    ],
  });
  try {
    await server.listen();
    await page.goto(new URL("/a13-test", server.resolvedUrls!.local[0]!).href);
    const nonTerminal = page.locator(panels + ':not([data-pane="ssh"],[data-pane="homecli"])');
    for (const id of ["home", "ssh", "one", "homecli", "two", "three"]) {
      if (id !== "home") await rail(page, id).click();
      await page.getByLabel(id + " 草稿", { exact: true }).fill("draft-" + id);
    }
    await expect(nonTerminal).toHaveCount(4);
    const audit = () =>
      page.evaluate(
        () =>
          JSON.parse(sessionStorage.getItem("audit")!) as {
            live: number;
            peak: number;
            log: [string, string, number][];
            terminals: Record<string, { opened: number; closed: number; instances: string[] }>;
          },
      );
    const before = await audit();
    for (const id of ["ssh", "homecli"]) {
      expect(before.terminals[id]).toMatchObject({ opened: 1, closed: 0 });
      expect(before.terminals[id]!.instances).toHaveLength(1);
    }
    const trigger = rail(page, "fifth");
    const prompt = page.getByRole("dialog", { name: "4 个页面都有未完成的工作" });
    for (const mode of ["cancel", "escape", "save"]) {
      await trigger.click();
      const cancel = prompt.getByRole("button", { name: "取消" });
      await expect(cancel).toBeFocused();
      await expect(prompt.getByRole("button", { name: /保存并释放/ })).toHaveCount(4);
      await expect(nonTerminal).toHaveCount(4);
      await expect(page.getByLabel("fifth 草稿")).toHaveCount(0);
      if (mode === "cancel") await cancel.click();
      if (mode === "escape") await page.keyboard.press("Escape");
      if (mode === "save") await prompt.getByRole("button", { name: "保存并释放one" }).click();
      await expect(prompt).toHaveCount(0);
      if (mode !== "save") {
        await expect(trigger).toBeFocused();
        await expect(page.getByLabel("three 草稿")).toBeVisible();
      }
    }
    await expect(page.getByLabel("fifth 草稿")).toBeVisible();
    await expect(nonTerminal).toHaveCount(4);
    await expect(page.getByLabel("one 草稿")).toHaveCount(0);
    expect(await page.evaluate(() => sessionStorage.getItem("one"))).toBe("draft-one");
    const after = await audit();
    expect(after.terminals).toEqual(before.terminals);
    expect(after.peak).toBe(4);
    expect(after.live).toBe(4);
    expect(after.log.slice(before.log.length)).toEqual([
      ["one", "unmount", 3],
      ["fifth", "mount", 4],
    ]);
    await expect(page.locator(panels + '[data-pane="fifth"]')).toHaveAttribute("data-layer", "active");
    for (const id of ["home", "two", "three", "ssh", "homecli"])
      await expect(page.getByLabel(id + " 草稿", { exact: true })).toHaveValue("draft-" + id);
  } finally {
    await server.close();
  }
});
