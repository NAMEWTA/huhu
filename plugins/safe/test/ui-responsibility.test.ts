import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "vitest";

const root = path.resolve(import.meta.dirname, "../src/ui");
const source = (file: string) => readFileSync(path.join(root, file), "utf8");
const lines = (text: string) => text.split("\n").length - 1;

test("个人工作区保留授权及当前选择，单一详情字段所有者持有显示和剪贴板生命周期", () => {
  const workspace = source("PersonalWorkspace.tsx");
  expect(lines(workspace)).toBeLessThanOrEqual(950);
  const fields = source("PersonalSecretFields.tsx");
  expect(lines(fields)).toBeLessThanOrEqual(450);
  expect(workspace).toContain('from "./PersonalSecretFields.js"');
  expect(workspace).toContain("<SecretGate.Provider");
  expect(workspace).toContain("<CurrentDetail>");
  expect(workspace).toContain("<PasswordValue");
  expect(workspace).toContain('"safe.accounts.reveal"');
  expect(workspace).toContain('"safe.entries.get"');
  expect(workspace).toContain("getSessionSignal={() => lifetime.current?.signal}");
  expect(workspace).not.toContain('from "./clipboard-proof.js"');
  expect(workspace).not.toContain("createContext<");
  expect(fields.match(/createContext<"hidden" \| "masked" \| "available">\("hidden"\)/gu)).toHaveLength(1);
  expect(fields).toContain("createClipboardProof(value, signal)");
  expect(fields).toContain("await authorizeClear(signal)");
  expect(fields).toContain("matchesCopy(proof, current.text)");
  expect(fields).not.toContain("useEngine(");
  expect(fields).not.toContain("engine.call(");
  expect(fields).not.toContain('"safe.accounts.reveal"');
});

test("原公共锁定与状态API共用唯一端点锁状态所有者，状态观察者无能力写入", () => {
  const hook = source("useSafeStatus.ts");
  expect(lines(hook)).toBeLessThanOrEqual(500);
  const state = source("safe-lock-state.ts");
  expect(lines(state)).toBeLessThanOrEqual(500);
  expect(hook).toContain('from "./safe-lock-state.js"');
  expect(hook).toContain('export type { SafeStatus, Session } from "./safe-lock-state.js"');
  expect(hook).toContain("export async function lockCurrentSafe(");
  expect(hook).toContain("export function useSafeStatus(");
  expect(hook).not.toContain("new WeakMap<");
  expect(hook).not.toContain("onSessionObservation(");
  expect(hook).toContain('"safe.lock"');
  expect(state.match(/new WeakMap<EngineClient\["endpoint"\]/gu)).toHaveLength(1);
  expect(state).toContain("engine.onSessionObservation");
  expect(state).toContain("engine.connectionGeneration");
  expect(state).toContain("state = createLockState()");
  expect(state).not.toContain("engine.call");
  expect(state).not.toContain('"safe.lock"');
});

test("保险箱业务布局不借用工作台外壳或通用行样式", () => {
  for (const file of [
    "EntryEditor.tsx",
    "SafeAudit.tsx",
    "SafeModule.tsx",
    "SafeSettingsPage.tsx",
    "PersonalWorkspace.tsx",
  ]) {
    expect(source(file)).not.toMatch(/className="[^"]*(?:\bshell-|\brow\b(?<!-row))/u);
  }
  expect(source("safe.css")).not.toContain(".shell-");
});
