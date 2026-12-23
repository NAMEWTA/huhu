import { networkInterfaces } from "node:os";
import { oauthFetch, oauthUrl } from "../src/engine/oauth-network.js";
import { createServer } from "node:http";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { expect, test, vi } from "vitest";
import { assertTarget, sourceFetch } from "../src/engine/network.js";

const { lookup } = vi.hoisted(() => ({ lookup: vi.fn<() => Promise<Array<{ address: string; family: number }>>>() }));
vi.mock("node:dns/promises", () => ({ lookup }));

test("explicit loopback accepts same-source reads but cannot redirect posts or cross the source on a later hop", async () => {
  const visits: string[] = [];
  let destination = "/ok";
  const server = createServer((req, res) => {
    visits.push(req.url!);
    if (req.url === "/ok") res.end("ready");
    else res.writeHead(307, { location: req.url === "/start" ? "/next" : destination }).end();
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const source = new URL("http://127.0.0.1:" + (server.address() as AddressInfo).port + "/start");
    for (const purpose of ["streamable-http", "sse", "oauth"] as const) {
      destination = "/ok";
      expect(await (await sourceFetch(source, purpose, source)).text()).toBe("ready");
      expect(visits.splice(0)).toEqual(["/start", "/next", "/ok"]);
      await expect(sourceFetch(source, purpose, source, { method: "POST", body: "private" })).rejects.toThrow();
      expect(visits.splice(0)).toEqual(["/start"]);
      for (destination of [
        "http://10.1.0.1/",
        "http://127.0.0.1:1/",
        "https://example.invalid/",
        "file:///bad",
        "http://169.254.169.254/",
      ]) {
        await expect(sourceFetch(source, purpose, source)).rejects.toThrow("许可");
        expect(visits.splice(0)).toEqual(["/start", "/next"]);
      }
    }
    await expect(sourceFetch(source, "sse", source, {}, () => source.href)).rejects.toThrow("Engine");
    expect(visits).toEqual([]);
  } finally {
    server.close();
  }
});

test("public origins reject mixed DNS answers, local aliases and alternate SSE send endpoints", async () => {
  const source = new URL("https://cloud.invalid/mcp");
  for (const value of [
    "https://localhost/",
    "https://127.1/",
    "https://[::ffff:127.0.0.1]/",
    "https://[fd00::1]/",
    "https://[fe80::1]/",
    "http://cloud.invalid/",
  ]) {
    expect(() => assertTarget(source, new URL(value), "oauth")).toThrow();
  }
  expect(() => assertTarget(source, new URL("https://other.invalid/send"), "sse")).toThrow();
  expect(() => assertTarget(source, new URL("https://auth.invalid/"), "oauth")).not.toThrow();
  for (const address of ["http://localhost:1234", "http://[::1]:1234", "http://192.168.1.2:1234"]) {
    const url = new URL(address);
    expect(() => assertTarget(url, url, "streamable-http")).not.toThrow();
  }
  lookup.mockClear().mockResolvedValueOnce([
    { address: "203.0.113.1", family: 4 },
    { address: "127.0.0.1", family: 4 },
  ]);
  await expect(sourceFetch(source, "streamable-http", source)).rejects.toThrow("许可");
  expect(lookup).toHaveBeenCalledOnce();
});

test("GET and HEAD follow exactly four redirects and refuse to dial the fifth", async () => {
  const hits: string[] = [];
  const server = createServer((req, res) => {
    hits.push(req.method + " " + req.url);
    const count = Number(req.url!.slice(1));
    if (count) res.writeHead(302, { location: "/" + (count - 1) }).end();
    else res.end("done");
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const base = new URL("http://127.0.0.1:" + (server.address() as AddressInfo).port);
    for (const method of ["GET", "HEAD"]) {
      const reply = await sourceFetch(base, "streamable-http", new URL("/4", base), { method });
      expect(await reply.text()).toBe(method === "GET" ? "done" : "");
      expect(hits.splice(0)).toEqual([4, 3, 2, 1, 0].map((n) => method + " /" + n));
      await expect(sourceFetch(base, "streamable-http", new URL("/5", base), { method })).rejects.toThrow("许可");
      expect(hits.splice(0)).toEqual([5, 4, 3, 2, 1].map((n) => method + " /" + n));
    }
  } finally {
    server.close();
  }
});

test("the validated address is dialled, then a changed DNS answer on the same origin is checked before the next hop", async () => {
  const visits: string[] = [];
  const server = createServer((req, res) => {
    visits.push(req.socket.localAddress + " " + req.headers.host + " " + req.url);
    res.writeHead(307, { location: "/next" }).end();
  });
  // Darwin does not assign additional IPv4 loopback aliases by default.
  const pinned = process.platform === "darwin" ? { address: "::1", family: 6 } : { address: "127.0.0.2", family: 4 };
  server.listen(0, pinned.address);
  await once(server, "listening");
  try {
    const url = new URL("http://localhost:" + (server.address() as AddressInfo).port + "/start");
    lookup
      .mockClear()
      .mockResolvedValueOnce([pinned])
      .mockResolvedValueOnce([{ address: "192.168.1.10", family: 4 }]);
    await expect(sourceFetch(url, "sse", url)).rejects.toThrow("许可");
    expect(lookup).toHaveBeenCalledTimes(2);
    expect(visits).toEqual([pinned.address + " " + url.host + " /start"]);
    for (const address of ["::ffff:127.0.0.2", "::ffff:10.0.0.1"]) {
      lookup.mockResolvedValueOnce([{ address, family: 6 }]);
      await expect(sourceFetch(url, "sse", url)).rejects.toThrow("许可");
    }
    expect(visits).toHaveLength(1);
  } finally {
    server.close();
  }
});

const localPrivate = Object.values(networkInterfaces())
  .flat()
  .find(
    (row) => row?.family === "IPv4" && /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(row.address),
  )?.address;
test.runIf(localPrivate)("an explicit private IPv4 source reaches its own local test listener", async () => {
  const server = createServer((req, res) => res.end(req.socket.localAddress));
  server.listen(0, localPrivate);
  await once(server, "listening");
  try {
    const url = new URL("http://" + localPrivate + ":" + (server.address() as AddressInfo).port + "/mcp");
    expect(await (await sourceFetch(url, "streamable-http", url)).text()).toBe(localPrivate);
  } finally {
    server.close();
  }
});

test("OAuth checks the current Engine address before each request and again on redirect", async () => {
  const hits: string[] = [];
  const server = createServer((req, res) => {
    hits.push(req.url!);
    if (req.url === "/start") res.writeHead(302, { location: "/mcp/" }).end();
    else res.end("allowed");
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const source = new URL("http://127.0.0.1:" + (server.address() as AddressInfo).port + "/mcp");
    let own = "http://localhost:1/mcp";
    const endpoint = () => own;
    const request = oauthFetch(source, new AbortController().signal, endpoint);
    expect(await (await request(source)).text()).toBe("allowed");
    own = "http://localhost:" + source.port + "/mcp";
    expect(() => oauthUrl(source, source, endpoint)).toThrow("Engine");
    for (const method of ["GET", "POST"]) await expect(request(source, { method })).rejects.toThrow("Engine");
    await expect(request(new URL("/start", source))).rejects.toThrow("Engine");
    expect(hits).toEqual(["/mcp", "/start"]);
  } finally {
    server.close();
  }
});
