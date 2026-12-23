import { expect, test } from "@playwright/test";
import type { ConnectionStatus, HostKeyPrompt } from "../../../plugins/ssh/src/shared/trust.js";
import { createHosts } from "../../../plugins/ssh/test/workbench-contract.js";
import { startWorkbenchTopology } from "../../../plugins/ssh/test/workbench-topology.js";
import { openApp, withPluginChoices } from "../helpers/launch.js";
import { desktopCall } from "./workbench.js";

test("SSH Engine 从空配置逐跳连接四个隔离夹具并回收连接", async () => {
  const topology = await startWorkbenchTopology({
    D: { onExec: (command) => (command === "echo fixture-d" ? { stdout: "fixture-d\n" } : undefined) },
  });
  let app: Awaited<ReturnType<typeof openApp>> | undefined;
  try {
    app = await openApp({}, withPluginChoices({ ssh: true }));
    const { page } = app;
    await expect(page.getByTestId("engine-state")).toHaveText("引擎就绪", { timeout: 20_000 });
    expect(await desktopCall(page, "ssh.hosts.list")).toEqual([]);
    let jumpHostIds: string[] = [];
    for (const [index, node] of topology.nodes.entries()) {
      const { hostId } = await desktopCall<{ hostId: string }>(page, "ssh.hosts.configure", {
        ...createHosts[index],
        vaultPassphrase: "ssh-fixture-wrap",
        port: node.port,
        jumpHostIds,
      });
      jumpHostIds = [hostId];
    }
    const [hostId] = jumpHostIds;
    const { attemptId } = await desktopCall<{ attemptId: string }>(page, "ssh.connect", { hostId, background: true });
    const current = async () =>
      (await desktopCall<ConnectionStatus[]>(page, "ssh.connections.status")).find(
        (status) => status.attemptId === attemptId,
      );
    for (const [hop, { server }] of topology.nodes.entries()) {
      let prompt: HostKeyPrompt | undefined;
      await expect
        .poll(async () => {
          const status = await current();
          prompt = status?.state === "waiting" ? status.prompt : undefined;
          return prompt;
        })
        .toMatchObject({ hop, fingerprint: server.fingerprint });
      expect(
        await desktopCall(page, "ssh.hostKey.decide", {
          attemptId,
          hop,
          promptId: prompt?.promptId,
          accept: true,
          remember: false,
        }),
      ).toEqual({ applied: true });
    }
    await expect.poll(async () => (await current())?.state).toBe("connected");
    expect(await desktopCall(page, "ssh.exec.run", { hostId, command: "echo fixture-d" })).toMatchObject({
      stdout: { text: "fixture-d\n" },
      exitCode: 0,
    });
    expect(topology.forwards).toEqual(
      topology.nodes
        .slice(1)
        .map(({ host }, index) => ({ from: topology.nodes[index]!.name, host, port: 22, allowed: true })),
    );
    await desktopCall(page, "ssh.disconnect", { hostId });
    await expect.poll(() => topology.nodes.map(({ server }) => server.closed())).toEqual([1, 1, 1, 1]);
  } finally {
    try {
      await app?.close();
    } finally {
      await topology.close();
    }
  }
});
