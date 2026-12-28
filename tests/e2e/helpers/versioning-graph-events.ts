import { expect, type Page, type WebSocketRoute } from "@playwright/test";
import { WebBootstrapSchema } from "../../../packages/contracts/src/public-host.js";

export async function graphSession(web: Page, origin: string) {
  const response = await web.request.get(origin + "/api/v1/bootstrap");
  try {
    expect(response.status()).toBe(200);
    const { sessionId, vaultInstance, draftScopeId } = WebBootstrapSchema.parse(await response.json());
    return { sessionId, vaultInstance, draftScopeId };
  } finally {
    await response.dispose();
  }
}

// Keep the real session and both directions of the event stream. No synthetic hello.
export async function interruptibleGraphEvents(web: Page) {
  let pair: { client: WebSocketRoute; server: WebSocketRoute } | undefined;
  let interrupted = false;
  await web.routeWebSocket(/\/ws\/events(?:\?|$)/, (client) => {
    if (interrupted) return client.close();
    pair = { client, server: client.connectToServer() };
  });
  const outage = web.getByText("与工作台的连接已中断", { exact: true });
  async function interrupt(offline?: () => Promise<void>) {
    await expect.poll(() => !!pair).toBe(true);
    const previous = pair!;
    interrupted = true;
    try {
      await web.context().setOffline(true);
      await previous.server.close();
      await previous.client.close();
      await expect(outage).toBeVisible();
      expect(await web.evaluate(() => navigator.onLine)).toBe(false);
      await offline?.();
      expect(pair === previous).toBe(true);
    } finally {
      interrupted = false;
      await web.context().setOffline(false);
    }
    await expect.poll(() => web.evaluate(() => navigator.onLine)).toBe(true);
    return previous;
  }
  async function reconnect() {
    const previous = await interrupt();
    await expect
      .poll(() => pair !== previous && new URL(pair!.client.url()).searchParams.has("lastSeq"), { timeout: 20_000 })
      .toBe(true);
    await expect(outage).toBeHidden();
  }
  return { reconnect, interrupt, current: () => pair };
}
