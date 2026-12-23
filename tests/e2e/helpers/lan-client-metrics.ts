import { expect, type Page, type WebSocketRoute } from "@playwright/test";
import { readFileSync, readlinkSync } from "node:fs";
import { isIPv4 } from "node:net";
import { cpus, networkInterfaces, release, totalmem } from "node:os";

export function lanDevice() {
  const peer = process.env.HUHU_LAN_PEER!;
  const [nic, ...others] = Object.values(networkInterfaces()).flatMap(
    (entries) => entries?.filter((entry) => entry.family === "IPv4" && !entry.internal) ?? [],
  );
  if (!nic || others.length || !isIPv4(peer) || peer.startsWith("127.") || peer === nic.address)
    throw new Error("需要独立网桥上的 Host 和另一客户端");
  const namespace = readlinkSync("/proc/self/ns/net");
  const clientNamespace = process.env.HUHU_LAN_NAMESPACE;
  expect(clientNamespace).toMatch(/^net:\[\d+\]$/);
  expect(clientNamespace).not.toBe(namespace);
  return {
    candidate: process.env.HUHU_LAN_SHA,
    image: process.env.HUHU_LAN_IMAGE,
    network: "Linux Docker internal bridge, no traffic shaping, shared physical machine",
    host: { address: nic.address, cidr: nic.cidr, namespace },
    client: { address: peer, namespace: clientNamespace, cpuQuota: 2, shmMiB: 1024, headless: true },
    machine: { kernel: release(), cpu: cpus()[0]?.model, logicalCpus: cpus().length, bytes: totalmem() },
  };
}

// Count only established sockets on the new public listener, excluding the Playwright control connection.
export function peerConnections(port: number, peer: string) {
  const remote = Buffer.from(peer.split(".").map(Number)).reverse().toString("hex").toUpperCase();
  return readFileSync("/proc/net/tcp", "utf8")
    .split("\n")
    .filter((line) => {
      const [, local, foreign, state] = line.trim().split(/\s+/);
      return state === "01" && parseInt(local!.split(":")[1]!, 16) === port && foreign!.startsWith(remote + ":");
    }).length;
}

export async function lanMetrics(web: Page) {
  const cdp = await web.context().newCDPSession(web);
  await cdp.send("Network.enable");
  const heap = async () => {
    const { usedSize, backingStorageSize } = await cdp.send("Runtime.getHeapUsage");
    return usedSize + backingStorageSize;
  };
  const totals = { receivedHttpBytes: 0, requestBodyBytes: 0, receivedWsPayloadBytes: 0 };
  cdp.on("Network.loadingFinished", ({ encodedDataLength }) => (totals.receivedHttpBytes += encodedDataLength));
  cdp.on(
    "Network.webSocketFrameReceived",
    ({ response }) =>
      (totals.receivedWsPayloadBytes += Buffer.byteLength(
        response.payloadData,
        response.opcode === 1 ? "utf8" : "base64",
      )),
  );
  const rpc: string[] = [];
  web.on("request", (request) => {
    const pathname = new URL(request.url()).pathname;
    totals.requestBodyBytes += request.postDataBuffer()?.length ?? 0;
    if (request.method() === "POST" && pathname === "/api/v1/call") rpc.push(request.postDataJSON().capability);
  });
  const responses: { status: number; startMs: number; firstByteMs: number; endMs: number }[] = [];
  const status = new WeakMap<object, number>();
  web.on("response", (response) => status.set(response.request(), response.status()));
  web.on("requestfinished", (request) => {
    const timing = request.timing();
    responses.push({
      status: status.get(request) ?? 0,
      startMs: timing.startTime,
      firstByteMs: timing.responseStart,
      endMs: timing.responseEnd,
    });
  });

  const phases: Record<string, object> = {};
  // One observation per phase. Wall time includes driving the UI and waiting for
  // the asserted result. Native download bytes are measured separately at the sink.
  async function measure<T>(name: string, action: () => Promise<T>) {
    const before = await heap();
    let peak = before;
    let samples = 1;
    const sample = async () => {
      const bytes = await heap();
      peak = Math.max(peak, bytes);
      samples++;
      return bytes;
    };
    const offset = responses.length;
    const bytes = { ...totals };
    const started = performance.now();
    const monitor = setInterval(() => void sample().catch(() => undefined), 25);
    let completed = false;
    try {
      const result = await action();
      completed = true;
      return result;
    } finally {
      clearInterval(monitor);
      const elapsedMs = performance.now() - started;
      const after = await sample();
      const rendererGrowth = peak - before;
      phases[name] = {
        completed,
        elapsedMs,
        rendererHeapAndBackingBytes: { before, peak, after, rendererGrowth, samples, intervalMs: 25 },
        receivedHttpBytes: totals.receivedHttpBytes - bytes.receivedHttpBytes,
        requestBodyBytes: totals.requestBodyBytes - bytes.requestBodyBytes,
        receivedWsPayloadBytes: totals.receivedWsPayloadBytes - bytes.receivedWsPayloadBytes,
        finishedRequests: responses.slice(offset),
      };
      if (completed && name === "downloadLarge") expect(rendererGrowth).toBeLessThan(16 * 1024 * 1024);
    }
  }
  return { cdp, phases, measure, rpc };
}

export async function observeTaskEvents(web: Page) {
  let active: { client: WebSocketRoute; server: WebSocketRoute } | undefined;
  const connections: {
    lastSeq: string | null;
    epoch: string | null;
    hello?: string;
    seq?: number;
    updates: { id: string; seq: number; atMs: number }[];
  }[] = [];
  await web.routeWebSocket(/\/ws\/events(?:\?|$)/, (socket) => {
    const server = socket.connectToServer();
    active = { client: socket, server };
    const params = new URL(socket.url()).searchParams;
    const entry: (typeof connections)[number] = {
      lastSeq: params.get("lastSeq"),
      epoch: params.get("epoch"),
      updates: [],
    };
    connections.push(entry);
    server.onMessage((message) => {
      if (active?.client !== socket) return;
      const frame = JSON.parse(message.toString());
      if (frame.type === "hello") entry.hello = frame.epoch;
      entry.seq = frame.seq;
      if (frame.type === "entity.changed" && frame.payload.kind === "task" && frame.payload.op === "updated")
        entry.updates.push({ id: frame.payload.id, seq: frame.seq, atMs: performance.now() });
      socket.send(message);
    });
  });
  return {
    connections,
    async disconnect() {
      if (!active || !connections.at(-1)?.hello) throw new Error("未收到事件流初始序号");
      const { client, server } = active;
      const mark = connections.length;
      await web.context().setOffline(true);
      active = undefined;
      await client.close();
      await server.close();
      expect(await web.evaluate(() => navigator.onLine)).toBe(false);
      return mark;
    },
  };
}
