import { EventEmitter } from "node:events";
import type { Socket } from "node:net";
import { z } from "zod";
import { authenticate, controlResponse, signature } from "../src/engine/provider-control.js";
import { readFileSync } from "node:fs";
import { expect, test, vi } from "vitest";

// Demarcate the transport boundary without collapsing the four provider
// launch plans, intent checks, capability probes or adapter identities.
test.each(["codex", "claude", "pi", "agy"])("%s uses the one authenticated provider channel", (provider) => {
  const load = (file: string) => readFileSync(new URL("../src/engine/" + file + ".ts", import.meta.url), "utf8");
  const driver = load(provider + "-dispatch");
  const sources = provider === "codex" ? [driver, load("codex-control")] : [driver];
  expect(driver).toContain('from "./provider-control.js"');
  expect(driver).toContain("implements ControlledProviderDriver");
  expect(driver).toContain("authenticate(");
  expect(driver).toContain("controlResponse(");
  for (const source of sources) {
    expect(source).not.toMatch(/function (?:controlResponse|authenticate)\b|createHmac\(/u);
  }
});

// The helper writes newline-delimited frames. Input can be split across reads.
function channel() {
  const events = new EventEmitter();
  const socket = Object.assign(events, {
    setEncoding: () => events,
    write: vi.fn(),
  }) as unknown as Socket;
  return { events, socket };
}
const secret = "a1".repeat(32);
const nonce = "fixture-nonce";
const schema = z.enum(["accepted", "refused"]);

test("all adapters can verify a fragmented ready frame and response, then release listeners", async () => {
  const { events, socket } = channel();
  const ready = authenticate(socket, nonce, secret);
  events.emit("connect");
  expect(socket.write).toHaveBeenCalledExactlyOnceWith(nonce + "\n");
  const response = signature(secret, "ready", nonce);
  events.emit("data", response.slice(0, 5));
  events.emit("data", response.slice(5) + "\n");
  expect(await ready).toBe(true);
  const reply = controlResponse(socket, nonce, secret, "stop-response", schema);
  events.emit(
    "data",
    JSON.stringify({ status: "accepted", mac: signature(secret, "stop-response", [nonce, "accepted"]) }),
  );
  events.emit("data", "\n");
  expect(await reply).toBe("accepted");
  expect(events.listenerCount("close")).toBe(0);
  expect(events.listenerCount("data")).toBe(0);
});

test.each(["close", "invalid", "timeout"])("%s remains unknown without retrying provider input", async (reason) => {
  vi.useFakeTimers();
  try {
    const { events, socket } = channel();
    const reply = controlResponse(socket, nonce, secret, "answer-response", schema);
    if (reason === "close") events.emit("close");
    if (reason === "invalid") events.emit("data", JSON.stringify({ status: "accepted" }) + "\n");
    vi.advanceTimersByTime(2000);
    expect(await reply).toBe("unknown");
    expect(socket.write).not.toHaveBeenCalled();
    expect(events.listenerCount("data")).toBe(0);
    expect(events.listenerCount("close")).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});
