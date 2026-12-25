import { existsSync, realpathSync } from "node:fs";
import { constants as osConstants } from "node:os";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { openRestartableOwnedApp, withPluginChoices } from "../helpers/launch.js";
import { call } from "../knowledge/session-slow-bridge.js";

async function endpoint(page: Page) {
  await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
  return page.evaluate(async () => (await window.huhuHost.engine()).baseUrl);
}

test("Mail 同宿两个私有桌面夹具，停放及重开原 Vault 不影响另一正在工作的夹具", async () => {
  const a = await openRestartableOwnedApp({}, withPluginChoices({ mail: true }));
  let b: Awaited<ReturnType<typeof openRestartableOwnedApp>> | undefined;
  try {
    b = await openRestartableOwnedApp({}, withPluginChoices({ mail: true }));
    const firstProcess = a.app.process();
    expect(firstProcess.pid).toEqual(expect.any(Number));
    const aEndpoint = await endpoint(a.page);
    const bEndpoint = await endpoint(b.page);
    expect(aEndpoint).not.toBe(bEndpoint);
    expect(a.vault).not.toBe(b.vault);
    const aProfile = await a.app.evaluate(({ app }) => app.getPath("userData"));
    const bProfile = await b.app.evaluate(({ app }) => app.getPath("userData"));
    expect(realpathSync.native(aProfile)).toBe(path.join(path.dirname(a.vault), "profile"));
    expect(realpathSync.native(bProfile)).toBe(path.join(path.dirname(b.vault), "profile"));
    expect(aProfile).not.toBe(bProfile);
    expect(await call(a.page, "settings.get", {})).toMatchObject({ mail: { accountWidth: 260 } });
    expect(await call(b.page, "settings.get", {})).toMatchObject({ mail: { accountWidth: 260 } });
    await call(a.page, "settings.update", { patch: { mail: { accountWidth: 440 } } });
    expect(await call(a.page, "settings.get", {})).toMatchObject({ mail: { accountWidth: 440 } });
    expect(await call(b.page, "settings.get", {})).toMatchObject({ mail: { accountWidth: 260 } });

    await a.park();
    expect(
      (Number.isSafeInteger(firstProcess.exitCode) && firstProcess.signalCode === null) ||
        (firstProcess.exitCode === null &&
          typeof firstProcess.signalCode === "string" &&
          Object.hasOwn(osConstants.signals, firstProcess.signalCode)),
    ).toBe(true);
    expect(existsSync(a.vault)).toBe(true);
    expect(await endpoint(b.page)).toBe(bEndpoint);
    expect(await call(b.page, "settings.get", {})).toMatchObject({ mail: { accountWidth: 260 } });

    const reopened = await a.reopen();
    expect(reopened.app).not.toBe(a.app);
    expect(reopened.app.process()).not.toBe(firstProcess);
    expect(await endpoint(reopened.page)).not.toBe(bEndpoint);
    expect(await reopened.app.evaluate(({ app }) => app.getPath("userData"))).toBe(aProfile);
    expect(await call(reopened.page, "settings.get", {})).toMatchObject({ mail: { accountWidth: 440 } });
    expect(await endpoint(b.page)).toBe(bEndpoint);
    await a.close();
    expect(existsSync(a.vault)).toBe(false);
    expect(existsSync(b.vault)).toBe(true);
    expect(await call(b.page, "settings.get", {})).toMatchObject({ mail: { accountWidth: 260 } });
  } finally {
    try {
      await a.close();
    } finally {
      await b?.close();
    }
  }
});
