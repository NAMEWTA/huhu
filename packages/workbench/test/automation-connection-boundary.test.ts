// @vitest-environment jsdom
import { expect, test } from "vitest";
import { EngineClient } from "../src/engine-client/client.js";
import { requestAutomationSource, takeAutomationSource } from "../src/state/automation-navigation.js";
import { bindOpenRequestSource } from "../src/state/open-request.js";

test("an earlier connection's instantaneous automation source cannot reach a new connection for the same vault", () => {
  const endpoint = {
    baseUrl: "http://localhost:4702",
    vaultId: "fixture-vault",
    host: { kind: "desktop" as const, token: "fixture-first" },
  };
  const a = new EngineClient(endpoint);
  const b = new EngineClient({ ...endpoint, host: { kind: "desktop", token: "fixture-second" } });
  const plan = { planId: "fixture-plan", source: { plugin: "notes", object: { kind: "wiki", id: "fixture-wiki" } } };
  const first = bindOpenRequestSource(a, () => true);
  requestAutomationSource(a, plan);
  const second = bindOpenRequestSource(b, () => true);
  try {
    expect(takeAutomationSource(b, "notes")).toBeUndefined();
  } finally {
    second();
    first();
  }
});
