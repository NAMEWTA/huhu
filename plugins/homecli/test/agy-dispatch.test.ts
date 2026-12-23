import { spawn, type ChildProcess } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { once } from "node:events";
import { afterEach, expect, test, vi } from "vitest";
import type { ExecutionBinding } from "@huhu/contracts";
import { executionReceiptIdentity } from "@huhu/contracts/execution-receipt/engine";
import { AgyDispatch, resolveAgyOptions } from "../src/engine/agy-dispatch.js";
import { nativeTerminalCodes, runArtifact } from "../src/engine/codex-dispatch.js";
import { registerControlledProviders } from "../src/engine/controlled-provider.js";
import { emptyAgentSettings } from "../src/shared/settings.js";

// A labelled protocol double, not evidence that stock AGY supports controls.
const fixture = String.raw`
const fs=require("node:fs");
const [mode,trace,...args]=process.argv.slice(2);
if(args.includes("--help")){
 console.log(mode==="tui"?"--prompt-interactive": [
 "--print","--input-format text, stream-json", "--output-format text, stream-json","--sandbox","--disable-slash-commands","--model","--effort"
 ].join("\n"));
 process.exit(0);
}
if(!args.includes("--print")||args[args.indexOf("--input-format")+1]!=="stream-json"||args[args.indexOf("--output-format")+1]!=="stream-json"||
 args[args.indexOf("--model")+1]!=="model-1"||args[args.indexOf("--effort")+1]!=="high"||!args.includes("--sandbox")||
 !process.env.ANTIGRAVITY_CLI_HOME||process.env.HOME!==process.env.ANTIGRAVITY_CLI_HOME||process.env.HC_TERMINAL_ID||process.env.HUHU_TASK_MCP_TOKEN)process.exit(2);
const emit=frame=>console.log(JSON.stringify(frame));
const conversation_id="conversation-1";
const caps={correlated_turns:true,deferred_choice:true,cancel_turn:true,terminal_result:true};
const probe=process.cwd()===process.env.HOME;
emit({event:"init",conversation_id,init:{cwd:process.cwd(),permission_mode:"read-only",capabilities:mode==="stock"||(mode==="refused"&&!probe)?{}:caps}});
let count=0,active;
const result=(fields={})=>emit({event:"result",result:{...active,status:"SUCCESS",num_turns:count,response:"执行完成",...fields}});
require("node:readline").createInterface({input:process.stdin}).on("line",line=>{
 const frame=JSON.parse(line);
 fs.appendFileSync(trace,frame.event+"\n");
 if(frame.event==="control_response"){
 const r=frame.response;
 if(r.request_id!=="q1"||r.turn_id!==active.turn_id||r.conversation_id!==conversation_id||r.answer!=="甲")process.exit(3);
 if(mode==="answer-lost"){emit({event:"control_response",response:{...r,turn_id:"other",status:"accepted"}});return;}
 emit({event:"control_response",response:{...r,status:"accepted"}});
 result();return;
 }
 if(frame.event==="control_request"){
 const r=frame.request;
 if(r.subtype!=="interrupt"||r.turn_id!==active.turn_id||r.conversation_id!==conversation_id)process.exit(4);
 result({status:"CANCELLED",request_id:r.request_id});return;
 }
 if(frame.event!=="user")process.exit(5);
 count++;
 active={conversation_id,turn_id:"turn-"+count};
 const step=(step_type,n,more)=>emit({event:"step_update",step_update:{...active,step_index:count*10+n,step_type,state:"DONE",...more}});
 if(mode==="echo")emit(frame);
 step("user_input",0,{client_message_id:mode==="wrong-intent"?"stale":frame.client_message_id});
 if(mode==="echo"){
 step("agent_response",1,{state:"ACTIVE",text_delta:frame.message.content.slice(0,2)});
 step("agent_response",1,{text_delta:frame.message.content.slice(2)});
 result({response:frame.message.content});process.exitCode=0;process.stdin.destroy();return;
 }
 if((mode==="choice"||mode==="answer-lost")&&count===1){
 emit({event:"control_request",request:{...active,request_id:"q1",subtype:"ask_user",question:"选哪个？",options:["甲","乙"]}});return;
 }
 if(mode==="lost")return;
 if(mode==="other")active.conversation_id="unrelated";
 if(mode==="missing")delete active.turn_id;
 step("agent_response",1,{text_delta:"正在处理"});
 if(mode==="stop")return;
 if(mode!=="exit")result(mode==="bad-result"?{turn_id:"other"}:{});
 if(["exit","missing","other","bad-result","wrong-intent"].includes(mode))process.stdin.destroy();
});
`;
const acpFixture = String.raw`
const [mode, trace, ...args] = process.argv.slice(2);
if (args.includes("--help")) {
  console.error(args.includes("acp") ? "Agent Client Protocol\n  --sandbox" : "  acp  Start ACP");
  process.exit(0);
}
if (args.join(" ") !== "acp --sandbox") process.exit(1);
const emit = frame => console.log(JSON.stringify({ jsonrpc: "2.0", ...frame }));
require("node:readline").createInterface({ input: process.stdin }).on("line", line => {
  const { id, method, params } = JSON.parse(line);
  if (method === "initialize") return emit({ id, result: { protocolVersion: 1, agentCapabilities: {} } });
  const sessionId = "conversation-1";
  if (method === "session/new") {
    if (mode === "acp-login") return emit({ id, error: { code: -32000, message: "Authentication required" } });
    return emit({ id, result: { sessionId } });
  }
  if (method !== "session/prompt" || params.sessionId !== sessionId || params.prompt[0].text !== "分析本次变更") process.exit(1);
  try { require("node:fs").writeFileSync(trace, "write"); process.exit(1); } catch (error) { if (error.code !== "EPERM") process.exit(2); }
  const chunk = (s, text) => emit({method:"session/update",params:{sessionId:s,update:{sessionUpdate:"agent_message_chunk",content:{type:"text",text}}}});
  chunk("foreign", "错误会话");
  chunk(sessionId, "只读完成");
  emit({id:"wrong",result:{stopReason:"end_turn"}});
  if (mode === "acp") emit({ id, result: { stopReason: "end_turn" } });
  else process.exit(0);
});
`;
class AcpFixtureDriver extends AgyDispatch {
  override get usesAcp() {
    return true;
  }
}
const identity = { vaultId: "vault", machineId: "machine", sessionId: "session", coreId: "core", attempt: "attempt" };
const input = { model: "model-1", effort: "high" };
const text = "分析本次变更";
const sha = createHash("sha256").update(text).digest("hex");
const wait = { timeout: 5000, interval: 25 };
const cleanup: Array<{ root: string; proc?: ChildProcess }> = [];
afterEach(async () => {
  for (const job of cleanup.splice(0)) {
    const proc = job.proc;
    if (proc && proc.exitCode === null && proc.signalCode === null) {
      const closed = once(proc, "close");
      proc.kill();
      await closed;
    }
    rmSync(job.root, { recursive: true, force: true, maxRetries: 8, retryDelay: 75 });
  }
});
function setup(mode: string) {
  const root = mkdtempSync(path.join(tmpdir(), "huhu-agy-test-"));
  const job: { root: string; proc?: ChildProcess } = { root };
  cleanup.push(job);
  const script = path.join(root, "stub.cjs"),
    trace = path.join(root, "trace");
  const acp = mode.startsWith("acp");
  writeFileSync(script, acp ? acpFixture : fixture);
  const options = resolveAgyOptions(
    {
      root,
      nodeBin: process.execPath,
      binary: process.execPath,
      home: path.join(root, "profile"),
      helper: path.resolve(import.meta.dirname, "../src/engine/agy-dispatch-helper.cjs"),
      fixtureArgs: [script, mode, trace],
    },
    () => undefined,
  );
  const driver = new (acp ? AcpFixtureDriver : AgyDispatch)(options, emptyAgentSettings);
  const signal = new AbortController().signal;
  async function launch() {
    const plan = await driver.prepare(acp ? {} : input);
    const [node, helper, file] = driver.start(plan, identity);
    job.proc = spawn(node!, [helper!, file!], {
      cwd: root,
      windowsHide: true,
      env: { ...process.env, HC_TERMINAL_ID: "t1g1", HUHU_TASK_MCP_TOKEN: "must-not-leak" },
      stdio: "ignore",
    });
    const session = {
      id: identity.sessionId,
      coreId: identity.coreId,
      attempt: identity.attempt,
      address: "t1g1",
      pid: job.proc.pid!,
      generation: "generation1",
    };
    const thread = () => driver.thread(identity.vaultId, identity.machineId, session);
    const failure = () => driver.startupFailure(identity.vaultId, identity.machineId, session);
    const execution = (n: number): ExecutionBinding => ({
      vaultId: identity.vaultId,
      taskId: "task",
      runId: "run-" + n,
      attempt: n,
      dispatchId: "dispatch-" + n,
      sessionBinding: {
        machineId: identity.machineId,
        sessionId: session.id,
        coreId: session.coreId,
        coreAddress: session.address,
        provider: "agy",
        nativeSessionId: "conversation-1",
        processGeneration: session.generation,
      },
    });
    const send = async (e: ExecutionBinding) => {
      driver.assertConfiguration(e, session);
      const channel = await driver.submit(e, session, signal);
      if (!channel) throw new Error("AGY input channel unavailable");
      channel.submit(text);
    };
    const reports = (e: ExecutionBinding, stopId: string | null = null) => [
      ...driver.readPendingReports(e, session, sha, undefined, () => stopId),
    ];
    const events = () => (existsSync(trace) ? readFileSync(trace, "utf8").trim().split("\n") : []);
    return { driver, session, thread, execution, send, reports, signal, failure, events, dir: path.dirname(file!) };
  }
  return { root, options, driver, launch };
}
async function ready(mode: string) {
  const context = await setup(mode).launch();
  await vi.waitFor(() => expect(context.thread()).toEqual({ threadId: "conversation-1", canContinue: true }), wait);
  return context;
}
test.skipIf(process.platform === "win32")(
  "生产入口链接允许组写但无桥接证明仍只能手动启动，拒绝非私有目录",
  async () => {
    const { root, options } = setup("stock");
    const binary = path.join(root, "agy");
    const target = path.join(root, "agy-cli");
    const helper = path.join(root, "helper.cjs");
    writeFileSync(
      target,
      '#!/usr/bin/env node\nconsole.log("--print\\n--input-format stream-json\\n--output-format stream-json");\n',
    );
    symlinkSync(target, binary);
    copyFileSync(options.helper!, helper);
    chmodSync(helper, 0o664);
    chmodSync(target, 0o775);
    const driver = new AgyDispatch({ ...options, binary, helper, fixtureArgs: [] }, emptyAgentSettings);
    await expect(driver.prepare({})).rejects.toMatchObject({ details: { reason: "manual_launch_only" } });
    chmodSync(root, 0o770);
    await expect(driver.prepare({})).rejects.toMatchObject({ details: { reason: "controlled_home_unsafe" } });
  },
);
test.each([
  ["tui", "manual_launch_only"],
  ["stock", "provider_acceptance_unavailable"],
] as const)("%s 缺少受控证据时只能手动启动且不预留会话", async (mode, reason) => {
  const { driver, root } = setup(mode);
  const refusal = { code: "HEADLESS_UNSUPPORTED", message: expect.stringContaining("手动启动"), details: { reason } };
  await expect(driver.prepare(input)).rejects.toMatchObject(refusal);
  await expect(driver.checkCapabilities(input)).rejects.toMatchObject(refusal);
  expect(readdirSync(root).filter((name) => name.startsWith("agy-"))).toEqual([]);
  expect(existsSync(path.join(root, "trace"))).toBe(false);
});
test("不继承写入、恢复和任务 MCP，且拒绝可变配置", async () => {
  const { driver } = setup("choice");
  expect(registerControlledProviders([driver]).get("agy")).toBe(driver);
  expect(driver.modes).toEqual(["new", "existing"]);
  expect(driver.adapterId).toBe("agy-controlled-v2");
  await expect(driver.prepare(input, { root: "x", rootIdentity: "x", files: [] })).rejects.toMatchObject({
    details: { reason: "workspace_write_bridge_unverified" },
  });
  await expect(driver.prepare({ ...input, resumeDispatchId: "prior" })).rejects.toMatchObject({
    details: { reason: "resume_bridge_unverified" },
  });
  const plan = await driver.prepare(input);
  expect(() => driver.start(plan, identity, {} as never)).toThrow();
  plan.effort = "low";
  expect(() => driver.start(plan, identity)).toThrow();
});
test("启动时协议退化只记录拒绝，不绑定线程", async () => {
  const { thread, failure } = await setup("refused").launch();
  await vi.waitFor(() => expect(failure()).toBe("provider_acceptance_unavailable"), wait);
  expect(thread()).toBeNull();
});
test("新建、原生问答单次确认、回执去重，同一进程可继续下一轮", async () => {
  const { driver, session, execution, send, reports, signal, events, thread, dir } = await ready("choice");
  if (process.platform !== "win32") {
    const { data } = JSON.parse(readFileSync(path.join(dir, "thread.json"), "utf8"));
    expect(path.isAbsolute(data.socket)).toBe(true);
    expect(Buffer.byteLength(data.socket)).toBeLessThanOrEqual(103);
    const socket = lstatSync(data.socket);
    expect(socket.isSocket()).toBe(true);
    expect(socket.mode & 0o777).toBe(0o600);
    expect(lstatSync(path.dirname(data.socket)).mode & 0o077).toBe(0);
  }
  const first = execution(1);
  await send(first);
  await vi.waitFor(() => expect(reports(first)[0]?.receipt.kind).toBe("question"), wait);
  const question = reports(first)[0]!;
  if (question.receipt.kind !== "question" || question.receipt.payload.mode !== "native_deferred")
    throw new Error("missing native question");
  const { requestId, nativeRequestId, requestVersion } = question.receipt.payload;
  const answer = { execution: first, requestId, nativeRequestId, requestVersion, replyId: "reply", answer: "甲" };
  expect(driver.reconcile(first, session)).toMatchObject({
    proof: { inputSha256: sha, nativeTurnId: "turn-1" },
    finished: false,
  });
  expect(driver.answerAccepted(answer, session)).toBe(false);
  const inspect = await driver.answer(answer, session, signal);
  expect(await inspect?.exchange("inspect")).toBe("not_sent");
  inspect?.close();
  const channel = await driver.answer(answer, session, signal);
  expect(driver.answerIntents.claim(answer)).toBe(true);
  expect(await channel?.exchange("submit")).toBe("unknown");
  channel?.close();
  expect(driver.answerIntents.claim({ ...answer, replyId: "again", answer: "乙" })).toBe(false);
  await vi.waitFor(() => expect(driver.answerAccepted(answer, session)).toBe(true), wait);
  expect(driver.answerAccepted({ ...answer, answer: "乙" }, session)).toBe(false);
  await vi.waitFor(() => expect(driver.reconcile(first, session)?.terminalStatus).toBe("completed"), wait);
  for (const report of reports(first))
    report.acknowledge({ stage: "agent_received", receipt: executionReceiptIdentity(report.receipt) });
  expect(reports(first)).toEqual([]);
  await vi.waitFor(() => expect(thread()?.canContinue).toBe(true), wait);
  const next = execution(2);
  await send(next);
  await vi.waitFor(
    () =>
      expect(reports(next)[0]?.receipt).toMatchObject({
        kind: "result",
        payload: { message: "执行完成" },
        execution: next,
      }),
    wait,
  );
  expect(driver.reconcile(next, session)?.proof.nativeTurnId).toBe("turn-2");
  expect(driver.reconcile(first, session)?.proof.nativeTurnId).toBe("turn-1");
  expect(events()).toEqual(["user", "control_response", "user"]);
}, 15000);
test("停止须有同轮请求及中断终态，错误代际和伪造签名不生效", async () => {
  const { driver, session, execution, send, reports, signal, dir } = await ready("stop");
  const e = execution(1);
  await send(e);
  await vi.waitFor(() => expect(driver.reconcile(e, session)?.finished).toBe(false), wait);
  const stop = { execution: e, stopId: "stop-1" };
  expect(await driver.stop(stop, { ...session, pid: session.pid + 1 }, signal)).toBeNull();
  expect(
    await driver.stop(
      { ...stop, execution: { ...e, sessionBinding: { ...e.sessionBinding, processGeneration: "other" } } },
      session,
      signal,
    ),
  ).toBeNull();
  const channel = await driver.stop(stop, session, signal);
  expect(await channel?.exchange("submit")).toBe("unknown");
  channel?.close();
  await vi.waitFor(() => expect(driver.reconcile(e, session)?.terminalStatus).toBe("interrupted"), wait);
  expect(driver.stopWritten(stop, session, "turn-1")).toBe(true);
  expect(driver.stopWritten({ ...stop, stopId: "wrong" }, session, "turn-1")).toBe(false);
  expect(reports(e, stop.stopId)[0]?.receipt).toMatchObject({
    kind: "failed",
    payload: { code: nativeTerminalCodes.stopped },
  });
  const file = path.join(dir, runArtifact(e, "receipt", 2) + ".json");
  const envelope = JSON.parse(readFileSync(file, "utf8"));
  writeFileSync(file, JSON.stringify({ ...envelope, mac: "0".repeat(64) }));
  expect(driver.reconcile(e, session)).toBeNull();
  expect(reports(e)).toEqual([]);
}, 15000);
test.each(["echo", "other", "missing", "wrong-intent", "exit", "bad-result"])(
  "%s 无法核验的事件或提前退出不产生成功回执",
  async (mode) => {
    const { driver, session, execution, thread, send, reports, dir } = await ready(mode);
    const e = execution(1);
    await send(e);
    await vi.waitFor(() => expect(existsSync(path.join(dir, "closed.json"))).toBe(true), wait);
    expect(thread()?.canContinue).toBe(false);
    if (mode === "exit" || mode === "bad-result")
      expect(driver.reconcile(e, session)).toMatchObject({ finished: false, proof: { nativeTurnId: "turn-1" } });
    else expect(driver.reconcile(e, session)).toBeNull();
    expect(reports(e)).toEqual([]);
  },
  15000,
);
test("写后未知只保留原意图，不重发同一输入", async () => {
  const { driver, session, execution, send, events, dir, signal } = await ready("lost");
  const e = execution(1);
  await send(e);
  await vi.waitFor(() => expect(events()).toEqual(["user"]), wait);
  expect(driver.reconcile(e, session)).toBeNull();
  expect(await driver.submit(e, session, signal)).toBeNull();
  expect(driver.reconcile(e, session)).toBeNull();
  expect(events()).toEqual(["user"]);
  expect(readdirSync(dir).filter((name) => name.endsWith("-intent.json"))).toHaveLength(1);
}, 15000);

test("另一轮回答确认不能解锁原问题，写后未知不能改答", async () => {
  const { driver, session, execution, send, reports, signal, events } = await ready("answer-lost");
  const e = execution(1);
  await send(e);
  await vi.waitFor(() => expect(reports(e)[0]?.receipt.kind).toBe("question"), wait);
  const receipt = reports(e)[0]!.receipt;
  if (receipt.kind !== "question" || receipt.payload.mode !== "native_deferred") throw new Error("missing question");
  const { requestId, requestVersion, nativeRequestId } = receipt.payload;
  const answer = { execution: e, requestId, requestVersion, nativeRequestId, replyId: "first", answer: "甲" };
  const channel = await driver.answer(answer, session, signal);
  expect(driver.answerIntents.claim(answer)).toBe(true);
  expect(await channel?.exchange("submit")).toBe("unknown");
  channel?.close();
  await vi.waitFor(() => expect(events()).toEqual(["user", "control_response"]), wait);
  const next = await driver.answer({ ...answer, replyId: "second", answer: "乙" }, session, signal);
  expect(await next?.exchange("inspect")).toBe("stale");
  next?.close();
  expect(driver.answerAccepted(answer, session)).toBe(false);
  expect(driver.reconcile(e, session)?.finished).toBe(false);
  expect(driver.answerIntents.lookup(answer)).toBe("original");
}, 15000);

test.skipIf(process.platform !== "darwin")("AGY 原生 ACP 允许新建只读派发，拒绝未核验的推理强度和写入", async () => {
  const { root, options } = setup("stock");
  const binary = path.join(root, "agy");
  writeFileSync(
    binary,
    `#!/bin/sh
if [ "$1" = acp ]; then
  printf 'Agent Client Protocol\\n  --sandbox\\n' >&2
else
  printf '  acp  Start ACP\\n' >&2
fi
`,
    { mode: 0o700 },
  );
  const driver = new AgyDispatch({ ...options, binary, fixtureArgs: [] }, emptyAgentSettings);
  await expect(driver.prepare({})).resolves.toMatchObject({ nativeChoiceBridge: false });
  await expect(driver.prepare({ effort: "high" })).rejects.toMatchObject({
    details: { reason: "provider_option_unsupported" },
  });
  await expect(driver.prepare({}, { root, rootIdentity: "workspace", files: [] })).rejects.toMatchObject({
    details: { reason: "workspace_write_bridge_unverified" },
  });
});

test.skipIf(process.platform !== "darwin")(
  "ACP 限制工作区写入，仅接受同会话回复及匹配请求的终态",
  async () => {
    const c = await ready("acp");
    const e = c.execution(1);
    await c.send(e);
    await vi.waitFor(
      () =>
        expect(c.driver.reconcile(e, c.session)).toMatchObject({
          proof: { inputSha256: sha },
          finished: true,
          terminalStatus: "completed",
        }),
      wait,
    );
    expect(c.reports(e)[0]?.receipt).toMatchObject({ kind: "result", payload: { message: "只读完成" } });
    expect(c.events()).toEqual([]);
  },
  15000,
);

test.skipIf(process.platform !== "darwin")(
  "ACP 登录失败和不匹配的响应不能签发回执",
  async () => {
    const login = await setup("acp-login").launch();
    await vi.waitFor(() => expect(login.failure()).toBe("agy_login_required"), wait);
    expect(login.thread()).toBeNull();
    const c = await ready("acp-wrong");
    const e = c.execution(1);
    await c.send(e);
    await vi.waitFor(() => expect(existsSync(path.join(c.dir, "closed.json"))).toBe(true), wait);
    expect(c.driver.reconcile(e, c.session)).toBeNull();
  },
  15000,
);
