import { KNOWLEDGE_CAPABILITY_CONTRACTS as contracts } from "@huhu/contracts";
import { expect, test } from "vitest";
import { knowledgeJobDescriptors } from "../src/engine/knowledge/jobs.js";

const entries = [
  ["knowledge.jobs.list", "read", "normal", false],
  ["knowledge.jobs.read", "read", "normal", false],
  ["knowledge.jobs.run", "execute", "high", true],
  ["knowledge.jobs.cancel", "write", "high", true],
  ["knowledge.jobs.plan", "read", "normal", false],
] as const;

test("the five knowledge jobs keep their catalog order and their actual shared in/out schemas", () => {
  expect(knowledgeJobDescriptors.map(({ name }) => name)).toEqual(entries.map(([name]) => name));
  for (const [name] of entries) {
    const descriptor = knowledgeJobDescriptors.find((entry) => entry.name === name);
    expect(descriptor?.input).toBe(contracts[name].input);
    expect(descriptor?.output).toBe(contracts[name].output);
    expect(Object.isFrozen(descriptor)).toBe(true);
  }
});

test("job metadata remains desktop-only, with durable intent only for run and cancel", () => {
  for (const [name, scope, risk, durable] of entries) {
    const descriptor = knowledgeJobDescriptors.find((entry) => entry.name === name);
    expect(descriptor).toMatchObject({ plugin: "notes", desktopOnly: true, exposable: false, defaultExposed: false });
    expect(descriptor?.scope).toBe(scope);
    expect(descriptor?.risk).toBe(risk);
    expect(descriptor?.idempotency).toBe(durable ? "durable" : undefined);
    expect(descriptor?.externalIntentRequired).toBe(durable ? true : undefined);
  }
});
