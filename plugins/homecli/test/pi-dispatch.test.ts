import { spawn, type ChildProcess } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { once } from "node:events";
import {
  appendFileSync,
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ExecutionBinding } from "@huhu/contracts";
import { executionReceiptIdentity } from "@huhu/contracts/execution-receipt/engine";
import { afterEach, expect, it } from "vitest";
import type { ControlledProviderDriver } from "../src/engine/controlled-provider.js";
import { PiDispatch, resolvePiOptions } from "../src/engine/pi-dispatch.js";
import { emptyAgentSettings } from "../src/shared/settings.js";

// Pi echoes command IDs but its native agent/turn events carry no request ID.
// Load the actual choice extension and reuse its RPC ID across processes.
const fixture = String.raw`
const fs=require("node:fs");
const [scenario,log,...args]=process.argv.slice(2);
const arg=name=>args[args.indexOf(name)+1];
if(process.argv.includes("--help")){
  console.log(scenario==="unsupported" ? "--mode text" : "--mode <mode> text, json, or rpc --agent-dir --session-dir --no-extensions --no-mcp --no-builtin-tools --tools --extension --no-context-files --no-skills --no-prompt-templates --no-themes");
  process.exit(0);
}
if(arg("--mode")!=="rpc" || arg("--agent-dir")!==process.env.PI_CODING_AGENT_DIR ||
  arg("--session-dir")!==process.env.PI_CODING_AGENT_SESSION_DIR || arg("--agent-dir")===arg("--session-dir") ||
  !args.includes("--no-mcp") || !args.includes("--no-extensions") || !args.includes("--no-builtin-tools") ||
  process.env.HC_TERMINAL_ID) process.exit(1);
const record=s=>fs.appendFileSync(log,s+"\n");
const emit=x=>console.log(JSON.stringify(x));
const sessionId="pi-thread";
const state={sessionId,model:{id:"sample",provider:"fixture"},thinkingLevel:"high",isStreaming:false,isCompacting:false,pendingMessageCount:0};
const rpcId="reused";
let tool,resolveChoice,serial=0;
const ui={
  notify:message=>emit({type:"extension_ui_request",id:"bridge",method:"notify",message}),
  select:(title,options)=>new Promise(resolve=>{
    resolveChoice=resolve;
    const event={type:"extension_ui_request",id:rpcId,method:"select",title,options};
    emit(event);
    emit(event);
  })
};
require(arg("--extension"))({
  registerTool:t=>{tool=t;},
  getActiveTools:()=>[arg("--tools")],
  on:(name,cb)=>{if(name==="session_start" && scenario!=="missing-bridge") cb({}, {ui});}
});
function finish(text){
  emit({type:"message_end",message:{role:"assistant",stopReason:"stop",content:[{type:"text",text}]}});
  emit({type:"agent_end",messages:[]});
  emit({type:"agent_settled",aborted:false});
}
function ask(){
  const args={question:"请选择",options:["甲","乙"]};
  const call={toolName:tool.name,toolCallId:"call-1",args};
  emit({type:"tool_execution_start",...call});
  tool.execute(call.toolCallId,args,undefined,undefined,{ui}).then(result=>{
    emit({type:"tool_execution_end",...call,result,isError:false});
    finish(result.content[0].text);
  }).catch(()=>{});
}
const timer=setInterval(()=>{
  if(fs.existsSync(log+".close")) process.exit(0);
  if(fs.existsSync(log+".late")){
    fs.unlinkSync(log+".late");
    finish("old");
  }
},20);
const lines=require("node:readline").createInterface({input:process.stdin});
lines.on("close",()=>{clearInterval(timer);});
lines.on("line",line=>{
  const cmd=JSON.parse(line);
  const reply=data=>emit({type:"response",command:cmd.type,success:true,id:cmd.id,data});
  if(cmd.type==="get_state") return reply(state);
  if(cmd.type==="abort"){
    record("abort");
    reply({});
    if(scenario==="race") finish("result first");
    if(scenario!=="abort-ack") emit({type:"agent_settled",aborted:true});
    return;
  }
  if(cmd.type==="extension_ui_response"){
    if(cmd.id!==rpcId || cmd.cancelled) return;
    record("answer:"+cmd.value);
    if(scenario==="lost-answer") return process.exit(0);
    resolveChoice(cmd.value);
    return;
  }
  if(cmd.type!=="prompt") return;
  record("prompt");
  if(scenario==="lost") return process.exit(0);
  if(scenario==="ack") return reply({});
  if(scenario==="wrong-id") {
    emit({type:"response",id:"different",command:"prompt",success:true,data:{disposition:"started"}});
  } else reply({disposition:scenario==="queued"?"queued":"started"});
  emit({type:"agent_start"});
  emit({type:"turn_start"});
  emit({type:"message_start",message:{role:"user",content:[{type:"text",text:scenario==="mismatch"?"wrong":cmd.message}],timestamp:++serial}});
  if(scenario==="wrong-id") return process.exit(0);
  if(scenario==="ask" || scenario==="lost-answer" || scenario==="abort-ack") return ask();
  if(scenario==="waiting" || scenario==="race") return;
  if(scenario==="switch") state.sessionId="different";
  finish(scenario==="empty"?"":"done:"+serial);
});
`;

const children: { child: ChildProcess; log: string }[] = [];
const roots: string[] = [];
const signal = new AbortController().signal;
const input = "执行\nsecond line";
const digest = createHash("sha256").update(input).digest("hex");
const poll = { timeout: 4500, interval: 25 };

afterEach(async () => {
  for (const { child, log } of children.splice(0)) {
    if (child.exitCode === null && !child.signalCode) {
      const closed = once(child, "close");
      writeFileSync(log + ".close", "");
      const timeout = setTimeout(() => child.kill(), 1500);
      try {
        await closed;
      } finally {
        clearTimeout(timeout);
      }
    }
  }
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 });
});

function setup(scenario: string, root = mkdtempSync(path.join(tmpdir(), "pi-dispatch-"))) {
  if (!roots.includes(root)) roots.push(root);
  const log = path.join(root, randomUUID() + ".log");
  const script = log + ".cjs";
  writeFileSync(script, fixture, { mode: 0o600 });
  const options = resolvePiOptions(
    {
      root,
      binary: process.execPath,
      nodeBin: process.execPath,
      helper: path.resolve(import.meta.dirname, "../src/engine/pi-dispatch-helper.cjs"),
      home: path.join(root, "private"),
      fixtureArgs: [script, scenario, log],
    },
    () => undefined,
  );
  const driver: ControlledProviderDriver = new PiDispatch(options, emptyAgentSettings);
  const journal = () => (existsSync(log) ? readFileSync(log, "utf8").trim().split("\n") : []);
  const identity = {
    vaultId: "vault",
    machineId: "machine",
    sessionId: "session",
    coreId: "core",
    attempt: randomUUID(),
  };
  async function launch() {
    const plan = await driver.prepare({ model: "fixture/sample", effort: "high" });
    const [node, ...args] = driver.start(plan, identity);
    const address = "t1g5";
    const child = spawn(node!, args, {
      cwd: root,
      windowsHide: true,
      stdio: "ignore",
      env: { ...process.env, HC_TERMINAL_ID: address },
    });
    children.push({ child, log });
    const session = {
      id: identity.sessionId,
      coreId: identity.coreId,
      attempt: identity.attempt,
      address,
      pid: child.pid!,
      generation: randomUUID(),
    };
    const thread = () => driver.thread(identity.vaultId, identity.machineId, session);
    const failure = () => driver.startupFailure?.(identity.vaultId, identity.machineId, session);
    return { session, thread, failure, child, directory: path.dirname(args[1]!) };
  }
  return { root, script, options, driver, identity, log, journal, launch };
}

async function begin(scenario: string, root?: string) {
  const base = setup(scenario, root);
  const { driver, identity } = base;
  const live = await base.launch();
  const { session, thread } = live;
  await expect.poll(thread, poll).toEqual({ threadId: "pi-thread", canContinue: true });
  const execution: ExecutionBinding = {
    vaultId: identity.vaultId,
    taskId: "task",
    runId: randomUUID(),
    attempt: 1,
    dispatchId: randomUUID(),
    sessionBinding: {
      machineId: identity.machineId,
      sessionId: session.id,
      coreId: session.coreId,
      coreAddress: session.address,
      processGeneration: session.generation,
      provider: "pi",
      nativeSessionId: thread()!.threadId,
    },
  };
  async function send(binding = execution, mode?: "allow_no_update") {
    const connection = await driver.submit(binding, session, signal);
    expect(connection).not.toBeNull();
    connection!.submit(input, mode);
    expect(() => connection!.submit(input)).toThrow();
  }
  const evidence = (binding = execution) => driver.reconcile(binding, session);
  const reports = (binding = execution, stopId: string | null = null, mode?: "allow_no_update") =>
    Array.from(driver.readPendingReports(binding, session, digest, mode, () => stopId));
  async function question(ack = true) {
    await send();
    await expect.poll(() => reports().length, poll).toBe(1);
    const { receipt, acknowledge } = reports()[0]!;
    if (receipt.kind !== "question" || receipt.payload.mode !== "native_deferred")
      throw new Error("missing Pi question");
    expect(receipt.payload.options).toEqual(["甲", "乙"]);
    if (ack) {
      acknowledge({ stage: "agent_received", receipt: executionReceiptIdentity(receipt) });
      expect(reports()).toEqual([]);
    }
    const { requestId, requestVersion, nativeRequestId } = receipt.payload;
    return { execution, requestId, requestVersion, nativeRequestId, replyId: randomUUID(), answer: "乙" };
  }
  return { ...base, ...live, execution, send, evidence, reports, question };
}

it("允许经父目录别名新建私有根，拒绝根本身是链接", async () => {
  const { root, options } = setup("ok");
  const alias = path.join(root, "alias");
  const target = path.join(root, "physical");
  mkdirSync(target, { mode: 0o700 });
  symlinkSync(target, alias, process.platform === "win32" ? "junction" : "dir");
  const prepare = (base: string) =>
    new PiDispatch({ ...options, root: base, home: path.join(base, "private") }, emptyAgentSettings).prepare({});
  await expect(prepare(path.join(alias, "new"))).resolves.toMatchObject({
    home: path.join(realpathSync(target), "new", "private"),
  });
  await expect(prepare(alias)).rejects.toMatchObject({ details: { reason: "controlled_home_unsafe" } });
});

it.skipIf(process.platform === "win32")("接受组写的 npm 入口并锁定真实路径，复核变更并拒绝非私有目录", async () => {
  const { root, options, script, identity } = setup("ok");
  const binary = path.join(root, "pi");
  symlinkSync(script, binary);
  const driver = new PiDispatch({ ...options, binary, fixtureArgs: [] }, emptyAgentSettings);
  chmodSync(script, 0o775);
  const plan = await driver.prepare({});
  expect(plan).toMatchObject({ executable: realpathSync(script), args: [realpathSync(script)] });
  writeFileSync(script, readFileSync(script, "utf8") + "\n// changed\n");
  expect(() => driver.start(plan, identity)).toThrow();
  chmodSync(script, 0o664);
  await expect(driver.prepare({})).resolves.toMatchObject({ executable: realpathSync(script) });
  chmodSync(root, 0o770);
  await expect(driver.prepare({})).rejects.toMatchObject({ details: { reason: "controlled_home_unsafe" } });
});

it("拒绝缺失 RPC、历史恢复、写审批、MCP 和重叠目录，启动前复核程序", async () => {
  const unsupported = setup("unsupported");
  await expect(unsupported.driver.checkCapabilities({})).rejects.toMatchObject({
    details: { reason: "pi_rpc_protocol_unsupported" },
  });
  expect(readdirSync(path.join(unsupported.root, "pi-controls"))).toEqual([]);
  const { options, root, driver, identity, script } = setup("ok");
  expect(driver.modes).toEqual(["new", "existing"]);
  expect(driver.adapterId).toBe("pi-rpc-v1");
  await expect(driver.checkCapabilities({})).resolves.toMatchObject({ nativeChoiceBridge: true });
  await expect(driver.prepare({ resumeDispatchId: "old" })).rejects.toThrow();
  await expect(driver.prepare({}, { root, rootIdentity: "x", files: [] })).rejects.toThrow();
  for (const home of ["relative", path.join(root, "pi-controls"), path.dirname(root)]) {
    await expect(new PiDispatch({ ...options, home }, emptyAgentSettings).prepare({})).rejects.toThrow();
  }
  const plan = await driver.prepare({});
  expect(() => driver.start(plan, identity, {} as NonNullable<Parameters<typeof driver.start>[2]>)).toThrow();
  appendFileSync(script, "\n// changed");
  expect(() => driver.start(plan, identity)).toThrow();
  expect(readdirSync(path.join(root, "pi-controls"))).toEqual([]);
});

it("工具未激活时仅返回绑定到启动进程的拒绝原因", async () => {
  const { failure, thread } = await setup("missing-bridge").launch();
  await expect.poll(failure, poll).toBe("pi_choice_bridge_unavailable");
  expect(thread()).toBeNull();
});

it("首次受理、签名回执确认、同一线程续轮与防重投", async () => {
  const h = await begin("ok");
  if (process.platform !== "win32") {
    const { data } = JSON.parse(readFileSync(path.join(h.directory, "thread.json"), "utf8"));
    expect(path.isAbsolute(data.socket)).toBe(true);
    expect(Buffer.byteLength(data.socket)).toBeLessThanOrEqual(103);
    const socket = lstatSync(data.socket);
    expect(socket.isSocket()).toBe(true);
    expect(socket.mode & 0o777).toBe(0o600);
    expect(lstatSync(path.dirname(data.socket)).mode & 0o077).toBe(0);
  }
  await h.send();
  await expect.poll(() => h.evidence()?.finished, poll).toBe(true);
  const proof = h.evidence()!.proof;
  expect(proof).toMatchObject({ execution: h.execution, inputSha256: digest });
  expect(
    Array.from(h.driver.readPendingReports(h.execution, h.session, "0".repeat(64), undefined, () => null)),
  ).toEqual([]);
  const [first] = h.reports();
  expect(first!.receipt).toMatchObject({ kind: "result", payload: { message: "done:1" } });
  first!.acknowledge({ stage: "agent_received", receipt: executionReceiptIdentity(first!.receipt) });
  expect(h.reports()).toEqual([]);
  await h.send();
  const next = { ...h.execution, runId: randomUUID(), dispatchId: randomUUID() };
  await h.send(next);
  await expect.poll(() => h.evidence(next)?.finished, poll).toBe(true);
  expect(h.evidence(next)?.proof.nativeTurnId).not.toBe(proof.nativeTurnId);
  expect(h.reports(next)[0]?.receipt).toMatchObject({ kind: "result", payload: { message: "done:2" } });
  expect(h.journal()).toEqual(["prompt", "prompt"]);
  expect(h.evidence()?.proof).toEqual(proof);
  const file = readdirSync(h.directory).find(
    (f) => f.endsWith("-receipt.json") && readFileSync(path.join(h.directory, f), "utf8").includes(proof.id),
  )!;
  const target = path.join(h.directory, file);
  writeFileSync(target, readFileSync(target, "utf8").replace(proof.id, "0".repeat(64)));
  expect(h.evidence()).toBeNull();
  expect(h.evidence(next)?.finished).toBe(true);
});

it.each(["queued", "ack", "wrong-id", "mismatch", "lost"])(
  "仅排队、无关联或写后断线不能受理或重发 — %s",
  async (scenario) => {
    const h = await begin(scenario);
    await h.send();
    await expect.poll(() => h.thread()?.canContinue, poll).toBe(false);
    expect(h.evidence()).toBeNull();
    expect(h.reports()).toEqual([]);
    expect(await h.driver.submit(h.execution, h.session, signal)).toBeNull();
    expect(h.journal()).toEqual(["prompt"]);
  },
);

it("重复提问和重复回答仅消费一次，必须观察原工具结果", async () => {
  const h = await begin("ask");
  const answer = await h.question();
  const open = () => h.driver.answer(answer, h.session, signal);
  expect(await (await open())!.exchange("inspect")).toBe("not_sent");
  expect(h.driver.answerIntents.claim(answer)).toBe(true);
  expect(await (await open())!.exchange("submit")).toBe("unknown");
  await expect.poll(() => h.driver.answerAccepted(answer, h.session), poll).toBe(true);
  expect(h.driver.answerIntents.claim(answer)).toBe(false);
  expect(await (await open())!.exchange("submit")).toBe("accepted");
  const changed = { ...answer, answer: "甲", replyId: randomUUID() };
  expect(await (await h.driver.answer(changed, h.session, signal))!.exchange("submit")).toBe("stale");
  await expect.poll(() => h.evidence()?.finished, poll).toBe(true);
  expect(h.reports()[0]?.receipt).toMatchObject({ kind: "result", payload: { message: "乙" } });
  expect(h.journal()).toEqual(["prompt", "answer:乙"]);
});

it("回答写后断线保留未知，控件号在重连进程复用时拒绝旧答案", async () => {
  const old = await begin("lost-answer");
  const answer = await old.question();
  expect(old.driver.answerIntents.claim(answer)).toBe(true);
  await (await old.driver.answer(answer, old.session, signal))!.exchange("submit");
  await expect.poll(() => old.thread()?.canContinue, poll).toBe(false);
  expect(old.driver.answerAccepted(answer, old.session)).toBe(false);
  expect(old.driver.answerIntents.lookup(answer)).toBe("original");
  expect(await old.driver.answer(answer, old.session, signal)).toBeNull();
  expect(old.journal()).toEqual(["prompt", "answer:乙"]);
  const fresh = await begin("ask", old.root);
  const next = await fresh.question();
  expect(next.nativeRequestId).not.toBe(answer.nativeRequestId);
  expect(await fresh.driver.answer(answer, fresh.session, signal)).toBeNull();
  const stale = await fresh.driver.answer({ ...answer, execution: fresh.execution }, fresh.session, signal);
  expect(await stale!.exchange("submit")).toBe("stale");
  expect(fresh.journal()).toEqual(["prompt"]);
});

it("等待时关闭不伪造终态和答案", async () => {
  const h = await begin("ask");
  const answer = await h.question(false);
  writeFileSync(h.log + ".close", "");
  await expect.poll(() => h.thread()?.canContinue, poll).toBe(false);
  expect(h.evidence()?.finished).toBe(false);
  expect(h.driver.answerAccepted(answer, h.session)).toBe(false);
  expect(await h.driver.answer(answer, h.session, signal)).toBeNull();
  expect(h.reports()).toEqual([]);
});

it("旧进程迟到结果和退出不改变新代际，即使线程、终端及会话号复用", async () => {
  const old = await begin("waiting");
  await old.send();
  await expect.poll(() => old.evidence()?.finished, poll).toBe(false);
  const fresh = await begin("waiting", old.root);
  await fresh.send();
  await expect.poll(() => fresh.evidence()?.finished, poll).toBe(false);
  const before = fresh.evidence();
  writeFileSync(old.log + ".late", "");
  await expect.poll(() => old.evidence()?.finished, poll).toBe(true);
  writeFileSync(old.log + ".close", "");
  await expect.poll(() => old.thread()?.canContinue, poll).toBe(false);
  expect(fresh.evidence(old.execution)).toBeNull();
  expect(fresh.driver.reconcile(fresh.execution, { ...fresh.session, pid: old.session.pid })).toBeNull();
  expect(fresh.evidence()).toEqual(before);
  expect(fresh.reports()).toEqual([]);
  expect(fresh.thread()?.canContinue).toBe(true);
});

it.each(["ask", "abort-ack"])("停止等待中的 Pi，只认同轮中断证据 — %s", async (scenario) => {
  const h = await begin(scenario);
  await h.question();
  const stop = { execution: h.execution, stopId: randomUUID() };
  const open = () => h.driver.stop(stop, h.session, signal);
  expect(await (await open())!.exchange("inspect")).toBe("not_sent");
  await (await open())!.exchange("submit");
  await expect.poll(() => h.journal(), poll).toEqual(["prompt", "abort"]);
  const turn = h.evidence()!.proof.nativeTurnId!;
  expect(h.driver.stopWritten(stop, h.session, turn)).toBe(true);
  expect(h.driver.stopWritten(stop, h.session, "wrong")).toBe(false);
  expect(h.driver.stopWritten({ ...stop, stopId: "wrong" }, h.session, turn)).toBe(false);
  if (scenario === "abort-ack") {
    expect(await (await open())!.exchange("submit")).toBe("unknown");
    expect(h.evidence()?.finished).toBe(false);
    expect(h.reports(h.execution, stop.stopId)).toEqual([]);
  } else {
    await expect.poll(() => h.evidence()?.terminalStatus, poll).toBe("interrupted");
    expect(h.reports(h.execution, stop.stopId)[0]?.receipt).toMatchObject({
      kind: "failed",
      payload: { message: "用户已停止 Pi 执行" },
    });
    expect(h.reports()[0]?.receipt).toMatchObject({ kind: "failed", payload: { message: "Pi 执行被外部中断" } });
  }
  expect(h.journal()).toEqual(["prompt", "abort"]);
});

it("停止写入和正常结果竞态时以首次确认的终态结算", async () => {
  const h = await begin("race");
  await h.send();
  await expect.poll(() => h.evidence()?.finished, poll).toBe(false);
  const stop = { execution: h.execution, stopId: randomUUID() };
  await (await h.driver.stop(stop, h.session, signal))!.exchange("submit");
  await expect.poll(() => h.evidence()?.terminalStatus, poll).toBe("completed");
  const reports = h.reports(h.execution, stop.stopId);
  expect(reports).toHaveLength(1);
  expect(reports[0]?.receipt).toMatchObject({ kind: "result", payload: { message: "result first" } });
});

it("结束时原生会话变化，保留已受理但结果未知", async () => {
  const h = await begin("switch");
  await h.send();
  await expect.poll(() => h.thread()?.canContinue, poll).toBe(false);
  expect(h.evidence()?.finished).toBe(false);
  expect(h.reports()).toEqual([]);
});

it("显式允许无更新时才交回空结果", async () => {
  const h = await begin("empty");
  await h.send(h.execution, "allow_no_update");
  await expect.poll(() => h.evidence()?.finished, poll).toBe(true);
  expect(h.reports(h.execution, null, "allow_no_update")[0]?.receipt.kind).toBe("no_update");
  expect(h.reports()[0]?.receipt.kind).toBe("failed");
});
