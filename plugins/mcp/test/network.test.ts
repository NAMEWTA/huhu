import { lookup } from "node:dns/promises";
import { createServer } from "node:http";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { expect, test, vi } from "vitest";
import { assertTarget, sourceFetch } from "../src/engine/network.js";

vi.mock("node:dns/promises", () => ({
  lookup: vi.fn(async () => [
    { address: "203.0.113.1", family: 4 },
    { address: "127.0.0.1", family: 4 },
  ]),
}));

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
      for (destination of ["http://10.1.0.1/", "http://127.0.0.1:1/", "https://example.invalid/", "file:///bad", "http://169.254.169.254/"]) {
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
  for (const value of ["https://localhost/", "https://127.1/", "https://[::ffff:127.0.0.1]/", "https://[fd00::1]/", "https://[fe80::1]/", "http://cloud.invalid/"]) {
    expect(() => assertTarget(source, new URL(value), "oauth")).toThrow();
  }
  expect(() => assertTarget(source, new URL("https://other.invalid/send"), "sse")).toThrow();
  expect(() => assertTarget(source, new URL("https://auth.invalid/"), "oauth")).not.toThrow();
  for (const address of ["http://localhost:1234", "http://[::1]:1234", "http://192.168.1.2:1234"]) {
    const url = new URL(address);
    expect(() => assertTarget(url, url, "streamable-http")).not.toThrow();
  }
  await expect(sourceFetch(source, "streamable-http", source)).rejects.toThrow("许可");
  expect(lookup).toHaveBeenCalledOnce();
});
