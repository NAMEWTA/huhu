import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { startFakeSsh } from "../../../plugins/ssh/test/fake-server.js";
import { openOwnedApp as openApp, withPluginChoices } from "../helpers/launch.js";
import { desktopCall, fileGoto, sshTool } from "./workbench.js";

interface DirectoryTiming {
  requestCount: number;
  capability?: string;
  decoded?: number;
  commitMs?: number;
  firstFrameMs?: number;
  elapsedMs?: number;
  mounted?: number;
  visible?: number;
  firstIndex?: number;
  lastIndex?: number;
  geometryVerified?: boolean;
  bounds?: Record<string, number>;
}

test("A20 5000项本机回环合成SFTP：首屏、真实键盘跨窗口、唯一菜单和原选区", async () => {
  test.setTimeout(120000);
  const password = randomUUID();
  const server = await startFakeSsh({ password });
  const dir = "/home/test/a20-synthetic";
  server.fs.dirs.add(dir);
  for (let i = 0; i < 5000; i++)
    server.fs.files.set(dir + "/fixture-" + String(i).padStart(4, "0") + ".txt", Buffer.alloc(1));
  let fixture: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    fixture = await openApp({}, withPluginChoices({ ssh: true }));
    const { page, app } = fixture;
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setContentSize(1280, 800));
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20000 });
    const { hostId } = await desktopCall<{ hostId: string }>(page, "ssh.hosts.configure", {
      name: "A20仅本机回环夹具",
      host: "127.0.0.1",
      port: server.port,
      user: "fixture",
      authKind: "password",
      expectedRevision: null,
      vaultPassphrase: "ssh-fixture-wrap",
      credentials: [{ purpose: "password", action: "replace", value: password }],
    });
    await desktopCall(page, "ssh.workspace.runs.start", {
      name: "A20合成文件表",
      layout: { kind: "one" },
      panes: [{ hostId }],
    });
    await page.getByRole("button", { name: "远程连接", exact: true }).first().click();
    await sshTool(page, "工作区模板");
    await page.getByRole("button", { name: /A20合成文件表.*代次 1/ }).click();
    const run = page.getByTestId("ssh-workspace-run");
    await run.getByRole("button", { name: "信任并连接" }).click();
    await run.getByRole("button", { name: "分栏文件" }).click();
    const files = run.getByTestId("files-panel");
    await expect(files).toBeVisible();
    // The default layout places files below the terminal. Begin from the visible parent
    // directory; scrolling after a response would invalidate the first-frame proof.
    const list = files.locator(".ssh-file-list");
    const folder = list.locator('[data-file-row-name="a20-synthetic"]').getByTestId("files-open");
    await expect(folder).toBeVisible();
    await list.evaluate((el) => el.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" }));
    await expect(folder).toBeInViewport();
    // Observe the existing genuine renderer response after JSON decoding.
    // Only a numeric, isolated fixture timing is retained; no payload or token.
    await page.evaluate((target) => {
      const original = window.fetch;
      let started: number | undefined;
      const state: DirectoryTiming = { requestCount: 0 };
      let scheduled = false;
      const w = window as unknown as { a20Timing: typeof state; a20Restore: () => void };
      w.a20Timing = state;
      const observer = new MutationObserver(() => {
        if (started === undefined || state.elapsedMs !== undefined) return;
        const row = document.querySelector<HTMLElement>('[data-file-row-name="fixture-0000.txt"]');
        const table = row?.closest("table");
        if (!row || !table) return;
        if (scheduled) return;
        scheduled = true;
        const first = started;
        state.commitMs = performance.now() - first;
        requestAnimationFrame(() => {
          state.firstFrameMs = performance.now() - first;
          requestAnimationFrame(() => {
            // Same double-frame proxy as the historical E2; physical visibility is checked, not guessed.
            state.elapsedMs = performance.now() - first;
            const owner = row.closest<HTMLElement>(".ssh-file-list") ?? row.closest<HTMLElement>(".ssh-file-table");
            const header = table.tHead?.getBoundingClientRect();
            if (!owner || !header || !row.isConnected) return;
            const viewport = owner.getBoundingClientRect();
            const outer = owner.closest<HTMLElement>(".hu-scroll.ssh-pad");
            if (!outer) return;
            const pad = outer.getBoundingClientRect();
            const padTop = pad.top + outer.clientTop;
            const padLeft = pad.left + outer.clientLeft;
            const top = Math.max(0, padTop, viewport.top + owner.clientTop, header.bottom);
            const bottom = Math.min(
              innerHeight,
              padTop + outer.clientHeight,
              viewport.top + owner.clientTop + owner.clientHeight,
            );
            const left = Math.max(0, padLeft, viewport.left + owner.clientLeft);
            const right = Math.min(
              innerWidth,
              padLeft + outer.clientWidth,
              viewport.left + owner.clientLeft + owner.clientWidth,
            );
            const firstRow = row.getBoundingClientRect();
            state.bounds = {
              top,
              bottom,
              left,
              right,
              padTop,
              padBottom: padTop + outer.clientHeight,
              ownerTop: viewport.top,
              ownerHeight: owner.clientHeight,
              headerBottom: header.bottom,
              rowTop: firstRow.top,
              rowBottom: firstRow.bottom,
              scrollTop: owner.scrollTop,
              innerHeight,
            };
            const rows = [...table.querySelectorAll<HTMLElement>('[data-testid="files-row"]')];
            const css = getComputedStyle(table);
            const gap =
              css.borderCollapse === "collapse" ? 0 : Number.parseFloat(css.borderSpacing.split(" ").at(-1) ?? "");
            let filled = top,
              count = 0,
              valid = bottom > top && right > left && Number.isFinite(gap);
            for (const candidate of rows) {
              const rect = candidate.getBoundingClientRect();
              if (rect.bottom <= top || rect.top >= bottom) continue;
              const name = candidate.dataset.fileRowName;
              const idx = name && /^fixture-\d{4}\.txt$/u.test(name) ? Number(name.slice(8, 12)) : -1;
              const button = candidate.querySelector<HTMLButtonElement>('[data-testid="files-open"]');
              const box = button?.getBoundingClientRect();
              const allowance = count === 0 && top === header.bottom ? 2 * gap : gap;
              if (
                !button ||
                !box ||
                !name ||
                idx !== count ||
                button.disabled ||
                button.title !== name ||
                rect.height <= 0 ||
                box.height <= 0 ||
                box.width <= 0 ||
                box.right <= left ||
                box.left >= right ||
                getComputedStyle(button).visibility !== "visible" ||
                Math.max(top, rect.top) - filled > allowance + 0.5 ||
                Math.max(top, rect.top) - filled < -0.5
              )
                valid = false;
              if (!count) state.firstIndex = idx;
              state.lastIndex = idx;
              count++;
              filled = rect.bottom;
            }
            state.mounted = rows.length;
            state.visible = count;
            state.geometryVerified = valid && count > 1 && filled >= bottom - gap - 0.5;
          });
        });
      });
      observer.observe(document.body, { childList: true, subtree: true });
      window.fetch = async (...args) => {
        const response = await original(...args);
        try {
          const data = typeof args[1]?.body === "string" ? JSON.parse(args[1].body) : null;
          if (
            String(args[1]?.method).toUpperCase() === "POST" &&
            new URL(String(args[0]), location.href).pathname === "/api/v1/call" &&
            ["ssh.sftp.list", "ssh.fileSessions.prepareDirectory"].includes(data?.capability) &&
            data?.input?.path === target
          ) {
            const parse = response.json.bind(response);
            response.json = async () => {
              const decoded = await parse();
              const completed = performance.now();
              if (
                response.ok &&
                decoded?.ok === true &&
                decoded.data?.path === target &&
                Array.isArray(decoded.data.entries) &&
                decoded.data.entries.length === 5000
              ) {
                state.requestCount++;
                if (started === undefined) {
                  started = completed;
                  state.capability = data.capability;
                  state.decoded = decoded.data.entries.length;
                }
              }
              return decoded;
            };
          }
        } catch {
          /* do not change genuine fetch behavior */
        }
        return response;
      };
      w.a20Restore = () => {
        window.fetch = original;
        observer.disconnect();
      };
    }, dir);
    try {
      await fileGoto(files, dir);
      const table = files.locator("table[aria-rowcount='5001']");
      await expect(table).toBeVisible();
      const first = table.locator('[data-file-row-name="fixture-0000.txt"]');
      await expect(first).toBeVisible();
      const rows = table.getByTestId("files-row");
      await expect.poll(() => rows.count()).toBeLessThan(80);
      const readTiming = () => page.evaluate(() => (window as unknown as { a20Timing: DirectoryTiming }).a20Timing);
      try {
        await expect.poll(async () => (await readTiming()).elapsedMs !== undefined).toBe(true);
        const t = await readTiming();
        expect(t).toMatchObject({ requestCount: 1, decoded: 5000, geometryVerified: true, firstIndex: 0 });
        expect(t.visible!).toBeGreaterThan(1);
        expect(t.mounted!).toBeGreaterThanOrEqual(t.visible!);
        expect(t.mounted!).toBeLessThan(80);
        expect(t.commitMs!).toBeLessThanOrEqual(t.firstFrameMs!);
        expect(t.firstFrameMs!).toBeLessThanOrEqual(t.elapsedMs!);
        expect(t.elapsedMs!).toBeLessThanOrEqual(50);
      } finally {
        await test.info().attach("a20-sftp-5000-first-visible-frame", {
          body: JSON.stringify(await readTiming()),
          contentType: "application/json",
        });
      }
      await first.getByRole("checkbox", { name: "选择 fixture-0000.txt", exact: true }).check();
      await first.getByTestId("files-open").press("End");
      const last = table.locator('[data-file-row-name="fixture-4999.txt"]');
      await expect(last).toBeVisible();
      await expect(last.getByTestId("files-open")).toBeFocused();
      await expect(first).toHaveCount(0);
      await last.getByRole("checkbox", { name: "选择 fixture-4999.txt", exact: true }).check();
      await last.getByTestId("files-open").press("Shift+F10");
      const lastMenu = page.getByRole("menu", { name: "操作 fixture-4999.txt", exact: true });
      await expect(lastMenu).toBeVisible();
      await expect(page.getByRole("menu")).toHaveCount(1);
      const scroll = files.locator(".ssh-file-list");
      // Only observe the original genuine wheel. The inner horizontal scroll
      // container must allow vertical chaining into this actual list owner.
      await scroll.evaluate((owner) => {
        const inner = owner.querySelector<HTMLElement>(".ssh-file-table[data-file-virtual]");
        if (!inner) throw new Error("A20 virtual table is missing");
        const state = {
          before: owner.scrollTop,
          innerOverscrollY: getComputedStyle(inner).overscrollBehaviorY,
          outerOverscrollY: getComputedStyle(owner).overscrollBehaviorY,
          innerCanScrollY: inner.scrollHeight > inner.clientHeight,
          trusted: false,
          targetInOwner: false,
          targetInInner: false,
        };
        const witness = (event: Event) => {
          state.trusted = event.isTrusted;
          state.targetInOwner = event.target instanceof Node && owner.contains(event.target);
          state.targetInInner = event.target instanceof Node && inner.contains(event.target);
        };
        owner.addEventListener("wheel", witness, { capture: true, passive: true, once: true });
        const host = window as unknown as { a20ReadWheel: () => typeof state & { after: number } };
        host.a20ReadWheel = () => {
          owner.removeEventListener("wheel", witness, true);
          return { ...state, after: owner.scrollTop };
        };
      });
      try {
        await scroll.hover({ position: { x: 12, y: 12 } });
        await page.mouse.wheel(0, -200000);
        await expect(last).toHaveCount(0);
        await expect(lastMenu).toBeHidden();
        await expect(first).toBeVisible();
        await expect(first.getByTestId("files-open")).toBeInViewport();
        await expect(scroll).toHaveJSProperty("scrollTop", 0);
        const observed = await page.evaluate(() =>
          (
            window as unknown as {
              a20ReadWheel: () => {
                before: number;
                after: number;
                trusted: boolean;
                targetInOwner: boolean;
                targetInInner: boolean;
                innerOverscrollY: string;
                outerOverscrollY: string;
                innerCanScrollY: boolean;
              };
            }
          ).a20ReadWheel(),
        );
        expect(observed.before).toBeGreaterThan(0);
        expect(observed).toMatchObject({
          after: 0,
          trusted: true,
          targetInOwner: true,
          targetInInner: true,
          innerOverscrollY: "auto",
          outerOverscrollY: "contain",
        });
      } finally {
        await test.info().attach("a20-sftp-trusted-wheel", {
          body: JSON.stringify(
            await page.evaluate(() => (window as unknown as { a20ReadWheel: () => unknown }).a20ReadWheel()),
          ),
          contentType: "application/json",
        });
      }
      await expect(first.getByRole("checkbox", { name: "选择 fixture-0000.txt", exact: true })).toBeChecked();
      await expect(table.getByRole("checkbox", { name: "选择全部可见文件" })).toHaveJSProperty("indeterminate", true);
      await first.click({ button: "right" });
      const menu = page.getByRole("menu", { name: "操作 fixture-0000.txt", exact: true });
      await expect(menu).toBeVisible();
      await expect(page.getByRole("menu")).toHaveCount(1);
      await menu.getByRole("menuitem", { name: "属性", exact: true }).click();
      const properties = page.getByRole("dialog", { name: "远端文件属性", exact: true });
      await expect(properties).toContainText(dir + "/fixture-0000.txt");
      await expect(properties.getByLabel("权限（八进制）")).toBeVisible();
      await expect(page.locator("dialog:modal")).toHaveCount(1);
      await expect.poll(() => properties.evaluate((el) => el.contains(el.ownerDocument.activeElement))).toBe(true);
      await properties.getByRole("button", { name: "关闭", exact: true }).click();
      await expect(page.locator("dialog:modal")).toHaveCount(0);
      const firstMenuButton = first.getByRole("button", { name: "操作 fixture-0000.txt", exact: true });
      await expect(firstMenuButton).toBeFocused();
      expect(server.fs.files.size).toBe(5000);

      // A second real synthetic directory has the same 5000 names in a distinct
      // scope. Create it only after the original measurement and its validation.
      const alternate = "/home/test/a20-alternate";
      const alternatePath = alternate + "/fixture-0000.txt";
      server.fs.dirs.add(alternate);
      for (let i = 0; i < 5000; i++)
        server.fs.files.set(alternate + "/fixture-" + String(i).padStart(4, "0") + ".txt", Buffer.alloc(2));
      server.fs.permissions.set(alternatePath, 0o640);
      await first.getByTestId("files-open").press("End");
      await expect(last.getByTestId("files-open")).toBeFocused();
      await last.getByTestId("files-open").press("Shift+F10");
      await expect(lastMenu).toBeVisible();
      await fileGoto(files, alternate);
      await expect(files.getByTestId("files-path")).toHaveText(alternate);
      await expect(lastMenu).toBeHidden();
      await expect(scroll).toHaveJSProperty("scrollTop", 0);
      const alternateRow = table.locator('[data-file-row-name="fixture-0000.txt"]');
      await expect(alternateRow).toBeVisible();
      await expect(alternateRow.getByTestId("files-open")).toBeInViewport();
      await expect(last).toHaveCount(0);
      await expect(alternateRow.getByRole("checkbox", { name: "选择 fixture-0000.txt" })).not.toBeChecked();
      await alternateRow.getByRole("checkbox", { name: "选择 fixture-0000.txt" }).check();
      await alternateRow.getByTestId("files-open").press("Shift+F10");
      await expect(menu).toBeVisible();
      await expect(page.getByRole("menu")).toHaveCount(1);
      await menu.getByRole("menuitem", { name: "属性", exact: true }).click();
      await expect(properties).toContainText(alternatePath);
      await expect(properties.getByLabel("权限（八进制）")).toHaveValue("640");
      await expect.poll(() => properties.evaluate((el) => el.contains(el.ownerDocument.activeElement))).toBe(true);
      await properties.getByRole("button", { name: "关闭", exact: true }).click();
      await expect(page.locator("dialog:modal")).toHaveCount(0);
      await expect(alternateRow.getByRole("button", { name: "操作 fixture-0000.txt" })).toBeFocused();
      await fileGoto(files, dir);
      await expect(files.getByTestId("files-path")).toHaveText(dir);
      await expect(table).toBeVisible();
      await expect(first.getByRole("checkbox", { name: "选择 fixture-0000.txt" })).not.toBeChecked();
      await expect.poll(() => rows.count()).toBeLessThan(80);
      expect(server.fs.files.size).toBe(10000);
      expect(server.fs.files.get(dir + "/fixture-0000.txt")?.length).toBe(1);
      expect(server.fs.files.get(alternatePath)?.length).toBe(2);
    } finally {
      await page.evaluate(() => (window as unknown as { a20Restore: () => void }).a20Restore());
    }
  } finally {
    try {
      await fixture?.close();
    } finally {
      await server.close();
    }
  }
});
