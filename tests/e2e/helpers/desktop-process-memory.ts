import type { ElectronApplication, Page } from "@playwright/test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

// Same process identities as perf-note-journey. The peak is a lifetime high-water mark
// for each process, not a simultaneous sum or a peak attributed to the last click.
export async function desktopProcessMemory(app: ElectronApplication, page: Page, vault: string) {
  const runtime = join(vault, ".huhu", "runtime");
  const enginePids = readdirSync(runtime).map(
    (machine) => (JSON.parse(readFileSync(join(runtime, machine, "engine.json"), "utf8")) as { pid: number }).pid,
  );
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
