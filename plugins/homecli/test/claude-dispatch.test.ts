import { spawn, type ChildProcess } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import {
  chmodSync,
  copyFileSync,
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
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import type { ExecutionBinding } from "@huhu/contracts";
import { createExecutionReceiptAck } from "@huhu/contracts/execution-receipt/engine";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ClaudeDispatch } from "../src/engine/claude-dispatch.js";
import { nativeTerminalCodes, runArtifact } from "../src/engine/codex-dispatch.js";
import type { ControlledProviderDriver } from "../src/engine/controlled-provider.js";
import type { NativeAnswer } from "../src/engine/native-answer.js";
import { emptyAgentSettings } from "../src/shared/settings.js";

const script = String.raw`
const fs=require("node:fs"),path=require("node:path"),{randomUUID}=require("node:crypto");
const [mode,trace,...args]=process.argv.slice(2);
const arg=(name)=>args[args.indexOf(name)+1];
const record=(entry)=>fs.appendFileSync(trace,entry+"\n");
if(args.includes("--help")){
  console.log("--print\n--verbose\n--input-format <type> "+(mode==="one-way"?"text":"text, stream-json")+"\n--output-format <type> text, stream-json");
  process.exit(0);
}
if(!args.includes("--print") || !args.includes("--verbose") || arg("--input-format")!=="stream-json" || arg("--output-format")!=="stream-json" ||
   arg("--model")!=="sonnet" || arg("--effort")!=="high" || arg("--permission-prompt-tool")!=="stdio" || !args.includes("--replay-user-messages") ||
   !args.includes("--strict-mcp-config") || process.env.ANTHROPIC_API_KEY || process.env.HC_TERMINAL_ID ||
   process.env.HOME!==path.join(process.cwd(),"private","home") || process.env.CLAUDE_CONFIG_DIR!==path.join(process.cwd(),"private","config"))process.exit(2);
const session=arg("--session-id");
const emit=(event)=>console.log(JSON.stringify(event));
const send=(e)=>emit({session_id:session,uuid:randomUUID(),...e});
const finish=(result,extra={})=>send({type:"result",subtype:"success",is_error:false,result,...extra});
let active,tool,rpc;
const assistant=(content,extra={})=>send({type:"assistant",message:{role:"assistant",id:randomUUID(),content},parent_tool_use_id:null,...extra});
const text=[{type:"text",text:"working"}];
const input=require("node:readline").createInterface({input:process.stdin});
input.on("close",()=>process.exit(0));
input.on("line",line=>{
 const data=JSON.parse(line);
 if(data.type==="control_request"){
   const init=data.request.subtype==="initialize";
   emit({type:"control_response",response:{subtype:init && mode==="refusal"?"error":"success",request_id:data.request_id,response:{}}});
   if(!init){
     record(data.request.subtype);
     finish("other",{session_id:"other",terminal_reason:"aborted_streaming"});
     if(active!=="ack-only")finish("",{is_error:true,subtype:"error_during_execution",terminal_reason:"aborted_streaming"});
   }
   return;
 }
 if(data.type==="control_response"){
   if(data.response.request_id!==rpc)process.exit(3);
   const response=data.response.response;
   const answer=response.updatedInput?.answers?.["选择颜色"]??response.behavior;
   record("answer:"+answer);
   send({type:"user",message:{role:"user",content:[{type:"tool_result",tool_use_id:tool.id,content:"confirmed "+answer,is_error:response.behavior==="deny"}]}});
   finish("done:"+answer);
   return;
 }
 if(data.type!=="user" || data.session_id!==session || data.parent_tool_use_id!==null)process.exit(4);
 active=data.message.content;
 record("input:"+active);
 send({type:"system",subtype:"init"});
 if(active==="init")return;
 send({...data,isReplay:true});
 if(active==="foreign"){
   assistant(text,{session_id:"other"});
   assistant(text,{parent_message_id:"previous"});
   assistant(text,{parent_tool_use_id:"child"});
   finish("unrelated");
   return;
 }
 if(active==="echo")return;
 if(["ask","read","revoke","changed"].includes(active)){
   const ask=active==="ask";
   tool={type:"tool_use",id:randomUUID(),name:ask?"AskUserQuestion":"Read",input:ask?{questions:[{question:"选择颜色",options:[{label:"蓝"},{label:"绿"}]}]}:{file_path:path.join(process.cwd(),"note.txt")}};
   const parent=randomUUID();
   assistant([tool],{uuid:parent,parent_message_id:data.uuid});
   rpc=randomUUID();
   const request={type:"control_request",request_id:rpc,request:{subtype:"can_use_tool",tool_use_id:tool.id,tool_name:tool.name,input:tool.input,parent_message_id:parent}};
   send({...request,session_id:"foreign"});
   emit(request);
   emit(request);
   emit({...request,request_id:randomUUID()});
   if(active==="revoke"){
     emit({type:"control_cancel_request",request_id:rpc});
     emit(request);
     finish("revoked");
   }
   return;
 }
 assistant(text);
 if(!["stop","ack-only"].includes(active))finish(active==="empty"?"":"done:"+active);
});
`;

const identity = { vaultId: "vault", machineId: "machine", sessionId: "session", attempt: "attempt", coreId: "core" };
const sha = (value: string) => createHash("sha256").update(value).digest("hex");
const signals = () => new AbortController().signal;
const wait = { timeout: 5000, interval: 25 };
let directory: string;
let processHandle: ChildProcess | undefined;
afterEach(async () => {
  const child = processHandle;
  processHandle = undefined;
  if (child && child.exitCode === null && !child.signalCode) {
    const closed = once(child, "close");
    child.kill();
    await closed;
  }
  if (directory) rmSync(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

function setup(mode = "ok") {
  directory = realpathSync(mkdtempSync(path.join(tmpdir(), "claude-protocol-")));
  const workspace = mode === "alias" ? path.join(directory, "alias") : directory;
  if (mode === "alias") {
    const target = path.join(directory, "physical");
    mkdirSync(target);
    symlinkSync(target, workspace, process.platform === "win32" ? "junction" : "dir");
  }
  const root = path.join(workspace, "private");
  const fixture = path.join(directory, "provider.cjs");
  const trace = path.join(directory, "trace");
  writeFileSync(fixture, script);
  writeFileSync(path.join(directory, "note.txt"), "test");
  const settings = emptyAgentSettings();
  const options = {
    root,
    helper: path.resolve(import.meta.dirname, "../src/engine/claude-dispatch-helper.cjs"),
    binary: process.execPath,
    nodeBin: process.execPath,
    home: path.join(root, "config"),
    fixtureArgs: [fixture, mode, trace],
  };
  const driver: ControlledProviderDriver = new ClaudeDispatch(options, () => settings);
  return {
    driver,
    settings,
    options,
    log: () => (existsSync(trace) ? readFileSync(trace, "utf8").trim().split("\n") : []),
  };
}

async function start(mode = "ok") {
  const state = setup(mode);
  const { driver } = state;
  const plan = await driver.prepare({ model: "sonnet", effort: "high" });
  const [node, ...args] = driver.start(plan, identity);
  const address = "t1g99";
  const cwd = realpathSync(path.dirname(state.options.root));
  const env: NodeJS.ProcessEnv = { ...process.env, HC_TERMINAL_ID: address, ANTHROPIC_API_KEY: "do-not-forward" };
  if (mode === "alias" && process.platform !== "win32") {
    const temp = path.join(directory, "长".repeat(32));
    mkdirSync(temp, { mode: 0o700 });
    env["TMPDIR"] = temp;
  }
  const child = spawn(node!, args, { cwd, windowsHide: true, env, stdio: "ignore" });
  processHandle = child;
  const session = {
    id: identity.sessionId,
    coreId: identity.coreId,
    attempt: identity.attempt,
    pid: child.pid!,
    address,
    generation: "generation",
  };
  const thread = () => driver.thread(identity.vaultId, identity.machineId, session);
  const refusal = () => driver.startupFailure?.(identity.vaultId, identity.machineId, session);
  await vi.waitFor(() => expect(thread() || refusal()).toBeTruthy(), wait);
  return { ...state, session, thread, refusal, runDir: path.dirname(args[1]!) };
}

async function launch() {
  const state = await start();
  const { driver, session, thread } = state;
  expect(thread()).toMatchObject({ canContinue: true });
  const execution = (id: string): ExecutionBinding => ({
    vaultId: identity.vaultId,
    taskId: "task",
    runId: "run-" + id,
    dispatchId: "dispatch-" + id,
    attempt: 1,
    sessionBinding: {
      machineId: identity.machineId,
      sessionId: session.id,
      coreId: session.coreId,
      coreAddress: session.address,
      processGeneration: session.generation,
      provider: "claude",
      nativeSessionId: thread()!.threadId,
    },
  });
  async function submit(text: string, resultMode?: "allow_no_update") {
    const run = execution(text);
    const channel = await driver.submit(run, session, signals());
    if (!channel) throw Error("missing channel");
    channel.submit(text, resultMode);
    await vi.waitFor(() => expect(state.log()).toContain("input:" + text), wait);
    return run;
  }
  const reports = (text: string, stopId: string | null = null, resultMode?: "allow_no_update") => [
    ...driver.readPendingReports(execution(text), session, sha(text), resultMode, () => stopId),
  ];
  const exchange = async (input: NativeAnswer, action: "inspect" | "submit") => {
    const channel = await driver.answer(input, session, signals());
    if (!channel) throw Error("missing answer channel");
    try {
      return await channel.exchange(action);
    } finally {
      channel.close();
    }
  };
  return { ...state, submit, execution, reports, exchange };
}

describe("Claude Code 双向受控派发", () => {
  it("通过父目录别名启动后仍能读取真实目录的签名线程", async () => {
    const { thread, runDir } = await start("alias");
    expect(thread()?.canContinue).toBe(true);
    if (process.platform === "win32") return;
    const { data } = JSON.parse(readFileSync(path.join(runDir, "thread.json"), "utf8"));
    expect(path.isAbsolute(data.socket)).toBe(true);
    expect(Buffer.byteLength(data.socket)).toBeLessThanOrEqual(103);
    const socket = lstatSync(data.socket);
    expect(socket.isSocket()).toBe(true);
    expect(socket.mode & 0o777).toBe(0o600);
    expect(lstatSync(path.dirname(data.socket)).mode & 0o077).toBe(0);
  });
  it.skipIf(process.platform === "win32")("解析程序和助手链接，允许组写，复核变更并拒绝非私有目录", async () => {
    const { options } = setup();
    const binary = path.join(directory, "claude");
    const helper = path.join(directory, "helper");
    const target = path.join(directory, "helper.cjs");
    symlinkSync(process.execPath, binary);
    copyFileSync(options.helper, target);
    symlinkSync(target, helper);
    const driver = new ClaudeDispatch({ ...options, binary, helper }, emptyAgentSettings);
    chmodSync(target, 0o664);
    const plan = await driver.prepare({});
    expect(plan).toMatchObject({ command: realpathSync(binary), helper: target });
    writeFileSync(target, readFileSync(target, "utf8") + "\n// changed\n");
    expect(() => driver.start(plan, identity)).toThrow();
    chmodSync(target, 0o775);
    await expect(driver.prepare({})).resolves.toMatchObject({ helper: target });
    chmodSync(options.home, 0o770);
    await expect(driver.prepare({})).rejects.toMatchObject({ details: { reason: "controlled_home_unsafe" } });
  });
  it("单向安装在创建运行目录前拒绝，不继承历史、MCP 和写入审批", async () => {
    const { driver, options } = setup("one-way");
    expect(driver.modes).toEqual(["new", "existing"]);
    await expect(driver.checkCapabilities({})).rejects.toMatchObject({
      details: { reason: "claude_bidirectional_stream_required" },
    });
    await expect(driver.prepare({ resumeDispatchId: "old" })).rejects.toMatchObject({
      details: { reason: "claude_mode_unsupported" },
    });
    await expect(driver.prepare({}, { root: directory, rootIdentity: "test", files: [] })).rejects.toMatchObject({
      details: { reason: "workspace_write_profile_unsupported" },
    });
    expect(() =>
      driver.start({}, identity, { key: {}, authorization: {} } as Parameters<typeof driver.start>[2]),
    ).toThrow();
    expect(readdirSync(path.join(options.root, "runs"))).toEqual([]);
  });
  it("拒绝全局配置与私有控制路径重叠", async () => {
    const { options } = setup();
    const globalConfig = new ClaudeDispatch({ ...options, home: path.join(homedir(), ".claude") }, emptyAgentSettings);
    await expect(globalConfig.prepare({})).rejects.toMatchObject({ details: { reason: "controlled_home_unsafe" } });
    const driver = new ClaudeDispatch({ ...options, home: path.join(options.root, "runs") }, emptyAgentSettings);
    await expect(driver.prepare({})).rejects.toMatchObject({ details: { reason: "controlled_home_unsafe" } });
  });
  it("初始化拒绝只登记签名失败，不发布可用线程", async () => {
    const { thread, refusal } = await start("refusal");
    expect(refusal()).toBe("claude_initialize_rejected");
    expect(thread()).toBeNull();
  });
  it("首次受理和同实例继续分轮签发，校验结果 ACK、输入摘要、代际与签名", async () => {
    const { submit, reports, driver, session, thread, runDir, log } = await launch();
    const first = await submit("first");
    await vi.waitFor(() => expect(driver.reconcile(first, session)?.finished).toBe(true), wait);
    await vi.waitFor(() => expect(thread()?.canContinue).toBe(true), wait);
    const proof = driver.reconcile(first, session)!.proof;
    expect(proof.inputSha256).toBe(sha("first"));
    expect([...driver.readPendingReports(first, session, sha("other"), undefined, () => null)]).toEqual([]);
    const [report] = reports("first");
    expect(report?.receipt).toMatchObject({ kind: "result", execution: first, payload: { message: "done:first" } });
    const ack = createExecutionReceiptAck(report!.receipt, "agent_received", report!.receipt);
    if (ack.status !== "ack") throw Error("missing ACK");
    report!.acknowledge(ack.ack);
    expect(reports("first")).toEqual([]);
    await submit("first");
    const next = await submit("empty", "allow_no_update");
    await vi.waitFor(() => expect(reports("empty", null, "allow_no_update")[0]?.receipt.kind).toBe("no_update"), wait);
    expect(log()).toEqual(["input:first", "input:empty"]);
    expect(driver.reconcile(next, session)?.proof.nativeTurnId).not.toBe(proof.nativeTurnId);
    expect(thread()?.threadId).toBe(first.sessionBinding.nativeSessionId);
    for (const patch of [
      { pid: session.pid + 1 },
      { address: "t2g1" },
      { attempt: "other" },
      { coreId: "other" },
      { generation: "other" },
    ]) {
      const stale = { ...session, ...patch };
      expect(driver.reconcile(first, stale)).toBeNull();
      expect(await driver.submit(next, stale, signals())).toBeNull();
    }
    for (const patch of [
      { provider: "codex" },
      { nativeSessionId: "other" },
      { machineId: "other" },
      { processGeneration: "other" },
    ]) {
      expect(
        await driver.submit({ ...next, sessionBinding: { ...next.sessionBinding, ...patch } }, session, signals()),
      ).toBeNull();
    }
    const file = path.join(runDir, runArtifact(first, "receipt", 2) + ".json");
    writeFileSync(file, JSON.stringify({ data: proof, mac: "0".repeat(64) }));
    expect(driver.reconcile(first, session)).toBeNull();
  });
  it.each(["init", "echo", "foreign"])("%s 无本轮回复，写后未知不重发", async (text) => {
    const { driver, session, submit, reports, log } = await launch();
    const execution = await submit(text);
    await submit(text);
    const channel = await driver.stop({ execution, stopId: "inspect" }, session, signals());
    expect(await channel?.exchange("inspect")).toBe("unknown");
    channel?.close();
    expect(driver.thread(identity.vaultId, identity.machineId, session)?.canContinue).toBe(false);
    expect(log()).toEqual(["input:" + text]);
    expect(driver.reconcile(execution, session)).toBeNull();
    expect(reports(text)).toEqual([]);
  });
  it.each([
    ["ask", "蓝", "蓝"],
    ["read", "允许一次", "allow"],
    ["read", "拒绝", "deny"],
  ])("%s 重复工具请求只应用一次 %s", async (text, answer, expected) => {
    const { driver, session, submit, exchange, reports, log } = await launch();
    const execution = await submit(text);
    await vi.waitFor(() => expect(reports(text)).toHaveLength(1), wait);
    const receipt = reports(text)[0]!.receipt;
    if (receipt.kind !== "question" || receipt.payload.mode !== "native_deferred")
      throw Error("missing native question");
    const { requestId, requestVersion, nativeRequestId, options } = receipt.payload;
    expect(options).toContain(answer);
    const input = { execution, requestId, requestVersion, nativeRequestId, replyId: "reply", answer };
    expect(await exchange({ ...input, requestVersion: 2 }, "inspect")).toBe("stale");
    expect(await exchange({ ...input, answer: "other" }, "inspect")).toBe("unsupported");
    expect(await exchange(input, "inspect")).toBe("not_sent");
    expect(driver.answerIntents.claim(input)).toBe(true);
    expect(driver.answerIntents.claim({ ...input, replyId: "another" })).toBe(false);
    expect(await exchange(input, "submit")).toBe("unknown");
    await vi.waitFor(() => expect(driver.answerAccepted(input, session)).toBe(true), wait);
    expect(driver.answerAccepted({ ...input, replyId: "another" }, session)).toBe(false);
    expect(await exchange(input, "submit")).toBe("stale");
    await vi.waitFor(
      () =>
        expect(reports(text)[0]?.receipt).toMatchObject({ kind: "result", payload: { message: "done:" + expected } }),
      wait,
    );
    expect(log()).toEqual(["input:" + text, "answer:" + expected]);
  });
  it("工具取消后重复请求无效，读授权绑定文件，配置撤回阻止继续", async () => {
    const { submit, driver, session, settings, reports, exchange, log } = await launch();
    await submit("revoke");
    await vi.waitFor(() => expect(reports("revoke")[0]?.receipt.kind).toBe("result"), wait);
    const execution = await submit("changed");
    await vi.waitFor(() => expect(reports("changed")[0]?.receipt.kind).toBe("question"), wait);
    const receipt = reports("changed")[0]!.receipt;
    if (receipt.kind !== "question" || receipt.payload.mode !== "native_deferred") throw Error("missing question");
    const { requestId, requestVersion, nativeRequestId } = receipt.payload;
    const input = { execution, requestId, requestVersion, nativeRequestId, replyId: "reply", answer: "允许一次" };
    writeFileSync(path.join(directory, "note.txt"), "different content");
    expect(await exchange(input, "submit")).toBe("stale");
    await vi.waitFor(() => expect(log()).toEqual(["input:revoke", "input:changed", "answer:deny"]), wait);
    expect(driver.answerAccepted(input, session)).toBe(false);
    settings.agents["claude"] = { enabled: false };
    expect(() => driver.assertConfiguration!(execution, session)).toThrow();
  });
  it.each(["stop", "ack-only"])("%s 只把本轮原生中断认作停止凭据", async (text) => {
    const { driver, session, submit, reports, log } = await launch();
    const execution = await submit(text);
    await vi.waitFor(() => expect(driver.reconcile(execution, session)).toBeTruthy(), wait);
    const turn = driver.reconcile(execution, session)!.proof.nativeTurnId!;
    const input = { execution, stopId: "user-stop" };
    const channel = await driver.stop(input, session, signals());
    expect(await channel?.exchange("submit")).toBe("unknown");
    channel?.close();
    await vi.waitFor(() => expect(log()).toEqual(["input:" + text, "interrupt"]), wait);
    expect(driver.stopWritten(input, session, turn)).toBe(true);
    expect(driver.stopWritten(input, session, "previous")).toBe(false);
    expect(driver.stopWritten({ ...input, stopId: "other" }, session, turn)).toBe(false);
    if (text === "ack-only") {
      expect(driver.reconcile(execution, session)?.finished).toBe(false);
      expect(reports(text, input.stopId)).toEqual([]);
    } else {
      await vi.waitFor(
        () =>
          expect(reports(text, input.stopId)[0]?.receipt).toMatchObject({
            kind: "failed",
            payload: { code: nativeTerminalCodes.stopped },
          }),
        wait,
      );
      expect(reports(text, "other")[0]?.receipt).toMatchObject({ payload: { code: nativeTerminalCodes.interrupted } });
    }
  });
});
