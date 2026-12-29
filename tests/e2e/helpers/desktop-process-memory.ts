import type { ElectronApplication, Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

function enginePidsFor(vault: string) {
  const runtime = join(vault, ".huhu", "runtime");
  return readdirSync(runtime).map(
    (machine) => (JSON.parse(readFileSync(join(runtime, machine, "engine.json"), "utf8")) as { pid: number }).pid,
  );
}

export async function engineResidentMiB(app: ElectronApplication, page: Page, vault: string) {
  if (process.platform === "win32") {
    const { engine } = await desktopProcessMemory(app, page, vault);
    if (!engine?.workingSetKiB) throw new Error("Electron 未返回当前 Engine 工作集");
    return engine.workingSetKiB / 1024;
  }
  const pids = enginePidsFor(vault);
  if (pids.length !== 1 || !pids[0]) throw new Error("无法确认测试库唯一的 Engine 进程");
  const rss = execFileSync("ps", ["-o", "rss=", "-p", String(pids[0])], { encoding: "utf8" });
  return Number(rss.trim()) / 1024;
}

// Same process identities as perf-note-journey. The peak is a lifetime high-water mark
// for each process, not a simultaneous sum or a peak attributed to the last click.
export async function desktopProcessMemory(app: ElectronApplication, page: Page, vault: string) {
  const enginePids = enginePidsFor(vault);
  const window = await app.browserWindow(page);
  try {
    const rendererPid = await window.evaluate((win) => win.webContents.getOSProcessId());
    return await app.evaluate(
      ({ app }, { rendererPid, enginePids }) => {
        const metrics = app.getAppMetrics();
        const read = (ids: number[]) => {
          const metric = metrics.find((item) => ids.includes(item.pid));
          if (!metric) return null;
          const { workingSetSize, peakWorkingSetSize } = metric.memory;
          return { workingSetKiB: workingSetSize || null, peakWorkingSetKiB: peakWorkingSetSize || null };
        };
        return { renderer: read([rendererPid]), engine: read(enginePids) };
      },
      { rendererPid, enginePids },
    );
  } finally {
    await window.dispose();
  }
}
