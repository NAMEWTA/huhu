import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, rmdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, expect, test } from "vitest";
import { OwnedDesktopProcesses, readOwnedChildLinks } from "../../../tests/e2e/helpers/owned-desktop-close.js";

const scopes = new Set<OwnedDesktopProcesses>();
const children = new Set<ChildProcess>();
const dirs = new Set<string>();
afterEach(async () => {
  for (const registry of scopes) registry.dispose();
  scopes.clear();
  for (const child of children) {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = once(child, "exit");
      child.stdin?.end();
      await exited;
    }
  }
  children.clear();
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
  dirs.clear();
});

async function start(nested = false) {
  const code = nested
    ? 'const cp=require("node:child_process");const child=cp.spawn(process.execPath,["-e","process.stdin.resume()"],{stdio:["pipe","ignore","ignore"]});child.on("spawn",()=>console.log("ready"));process.stdin.resume();process.stdin.once("end",()=>child.stdin.end());child.once("exit",()=>process.exit(0))'
    : 'console.log("ready");process.stdin.resume()';
  return startCode(code);
}

async function startCode(code: string) {
  const vault = mkdtempSync(path.join(tmpdir(), "huhu-owned-close-"));
  dirs.add(vault);
  const child = spawn(process.execPath, ["-e", code], { stdio: ["pipe", "pipe", "ignore"], cwd: vault });
  children.add(child);
  await once(child, "spawn");
  const registry = new OwnedDesktopProcesses(vault, child.pid!);
  scopes.add(registry);
  await once(child.stdout!, "data");
  const exit = once(child, "exit");
  return { child, registry, exit };
}

test.skipIf(process.platform !== "linux")("等待本次启动真实root和其已证实的子进程自然结束", async () => {
  const { child, registry, exit } = await start(true);
  registry.capture();
  expect(registry.registeredCount).toBeGreaterThanOrEqual(2);
  child.stdin!.end();
  await registry.waitForExit(5000);
  await exit;
});

test.skipIf(process.platform !== "linux")("仍活跃的本次真实root超时保持失败，不自行发送信号", async () => {
  const { child, registry, exit } = await start();
  await expect(registry.waitForExit(100)).rejects.toThrow("夹具仍有已登记进程未退出");
  expect(child.exitCode).toBeNull();
  expect(child.signalCode).toBeNull();
  child.stdin!.end();
  await exit;
});

test.skipIf(process.platform !== "linux")("另一独立普通夹具不属于本次启动子链，不能阻碍或被关闭", async () => {
  const a = await start(),
    b = await start();
  expect(a.registry.owns(b.child.pid!)).toBe(false);
  // Both ordinary roots were actually launched separately by this test. A
  // new metric for the independent root must not turn it into A's child.
  a.registry.registerAppMetrics([b.child.pid!]);
  expect(a.registry.owns(b.child.pid!)).toBe(false);
  a.child.stdin!.end();
  await a.registry.waitForExit(5000);
  await a.exit;
  expect(b.child.exitCode).toBeNull();
  expect(b.child.signalCode).toBeNull();
  b.child.stdin!.end();
  await b.exit;
});

test.skipIf(process.platform !== "linux")("真实新子进程的当前已知父身份核验后才纳入指标登记", async () => {
  const code =
    'const cp=require("node:child_process");let child;console.log("ready");process.stdin.resume();process.stdin.once("data",()=>{child=cp.spawn(process.execPath,["-e","process.stdin.resume()"],{stdio:["pipe","ignore","ignore"]});child.once("spawn",()=>console.log(child.pid));child.once("exit",()=>process.exit(0));});process.stdin.once("end",()=>child?.stdin.end())';
  const { child, registry, exit } = await startCode(code);
  // Stop periodic capture so this actually exercises the new metrics admission,
  // rather than an already registered PID from the child-list scan.
  registry.dispose();
  const next = once(child.stdout!, "data");
  child.stdin!.write("start\n");
  const [data] = await next;
  const pid = Number(String(data).trim());
  expect(Number.isSafeInteger(pid) && pid > 0).toBe(true);
  expect(registry.owns(pid)).toBe(false);
  registry.registerAppMetrics([pid]);
  expect(registry.owns(pid)).toBe(true);
  expect(registry.registeredCount).toBe(2);
  child.stdin!.end();
  await registry.waitForExit(5000);
  await exit;
});

test("已知仍活跃的夹具线程缺少子链文件，不能被当作真实空子链", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "huhu-own-child-links-"));
  dirs.add(dir);
  const thread = path.join(dir, "thread");
  mkdirSync(thread);
  const childrenFile = path.join(thread, "children");
  const observed = () =>
    readOwnedChildLinks(
      () => readFileSync(childrenFile, "utf8"),
      () => lstatSync(dir, { throwIfNoEntry: false })?.isDirectory() === true,
      () => lstatSync(thread, { throwIfNoEntry: false })?.isDirectory() === true,
    );
  writeFileSync(childrenFile, "");
  expect(observed()).toBe("");
  rmSync(childrenFile);
  expect(() => observed()).toThrow("本次夹具子链的观测未完整");
  rmdirSync(thread);
  expect(observed()).toBeUndefined();
});
