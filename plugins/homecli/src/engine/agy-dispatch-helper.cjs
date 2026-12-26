"use strict";

const { spawn } = require("node:child_process");
const { createHash, createHmac, timingSafeEqual } = require("node:crypto");
const {
  chmodSync,
  closeSync,
  lstatSync,
  mkdtempSync,
  openSync,
  readFileSync,
  readSync,
  realpathSync,
  renameSync,
  rmdirSync,
  statSync,
  writeFileSync,
} = require("node:fs");
const { createServer } = require("node:net");
const path = require("node:path");

/**
 * @param {unknown} value
 * @param {number} limit
 * @returns {value is string}
 */
const validText = (value, limit) =>
  typeof value === "string" && value.length <= limit && /\S/.test(value) && value.isWellFormed();

/** @param {string} file */
function executableSha256(file) {
  const handle = openSync(file, "r");
  try {
    const hash = createHash("sha256");
    const bytes = Buffer.allocUnsafe(1024 * 1024);
    for (let count; (count = readSync(handle, bytes)) > 0;) hash.update(bytes.subarray(0, count));
    return hash.digest("hex");
  } finally {
    closeSync(handle);
  }
}

/** @param {string | undefined} file */
function main(file) {
  if (file === undefined) throw new TypeError("Invalid launch file");
  const directory = path.dirname(file);
  const address = process.env.HC_TERMINAL_ID;
  const digest = /^[a-f0-9]{64}$/;
  /**
   * @param {unknown} value
   * @returns {value is string}
   */
  const validId = (value) => typeof value === "string" && /^[A-Za-z0-9._-]{1,128}$/.test(value);
  /** @type {import("./agy-helper-state.cjs").AgyLaunchFile} */
  const launch = JSON.parse(readFileSync(file, "utf8"));
  const { secret, plan, attempt, vaultId, machineId, sessionId, coreId, mac } = launch;
  if (![address, attempt, vaultId, machineId, sessionId, coreId].every(validId) || !digest.test(secret))
    throw new Error("Invalid binding");
  const owner = { address, pid: process.pid, attempt };
  /** @param {unknown} value */
  const hash = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
  const key = Buffer.from(secret, "hex");
  /**
   * @param {string} purpose
   * @param {unknown} data
   */
  const sign = (purpose, data) =>
    createHmac("sha256", key)
      .update(JSON.stringify([purpose, data]))
      .digest("hex");
  /**
   * @param {unknown} actual
   * @param {string} expected
   */
  const authentic = (actual, expected) =>
    typeof actual === "string" &&
    digest.test(actual) &&
    timingSafeEqual(Buffer.from(actual, "hex"), Buffer.from(expected, "hex"));
  if (!authentic(mac, sign("launch", [vaultId, machineId, sessionId, coreId, attempt, plan])))
    throw new Error("Invalid launch");
  /**
   * @param {string} name
   * @param {unknown} data
   */
  const save = (name, data) => {
    const target = path.join(directory, name + ".json");
    const temp = target + ".tmp";
    writeFileSync(temp, JSON.stringify({ data, mac: sign(name, data) }), { flag: "wx", mode: 0o600, flush: true });
    renameSync(temp, target);
  };
  writeFileSync(path.join(directory, "helper-started"), "", { flag: "wx", mode: 0o600, flush: true });
  const windows = process.platform === "win32";
  /** @param {string} state */
  const log = (state) => process.stdout.write("HUHU AGY: " + state + "\n");
  function unchanged() {
    const uid = () => {
      if (typeof process.getuid !== "function") throw new TypeError("process.getuid is not a function");
      return process.getuid();
    };
    /** @param {string} filePath */
    const stamp = (filePath) => {
      const s = lstatSync(filePath, { bigint: true });
      return (
        s.isFile() &&
        realpathSync(filePath) === filePath &&
        hash([filePath, String(s.dev), String(s.ino), String(s.size), String(s.mtimeNs), String(s.ctimeNs)])
      );
    };
    const home = lstatSync(plan.home, { bigint: true });
    const control = lstatSync(directory);
    return (
      control.isDirectory() &&
      realpathSync(directory) === directory &&
      (windows || (control.uid === uid() && !(control.mode & 0o077))) &&
      realpathSync(plan.home) === plan.home &&
      home.isDirectory() &&
      (windows || (home.uid === BigInt(uid()) && (home.mode & 0o077n) === 0n)) &&
      hash([plan.home, String(home.dev), String(home.ino), String(home.birthtimeNs)]) === plan.homeStamp &&
      stamp(realpathSync(process.execPath)) === plan.nodeStamp &&
      stamp(plan.command) === plan.binaryStamp &&
      stamp(realpathSync(__filename)) === plan.helperStamp
    );
  }
  try {
    if (
      typeof plan.nativeChoiceBridge !== "boolean" ||
      !unchanged() ||
      executableSha256(plan.command) !== plan.binarySha256 ||
      executableSha256(__filename) !== plan.helperSha256 ||
      !unchanged()
    )
      throw new Error("changed");
  } catch {
    save("startup-refusal", { ...owner, reason: "provider_binary_changed" });
    process.exitCode = 1;
    return;
  }
  const { home } = plan;
  /** @type {NodeJS.ProcessEnv} */
  const env = { HOME: home, ANTIGRAVITY_CLI_HOME: home, USERPROFILE: home, PATH: process.env.PATH };
  if (windows) {
    for (const name of ["SystemRoot", "WINDIR", "COMSPEC", "PATHEXT"]) env[name] = process.env[name];
    env.APPDATA = env.LOCALAPPDATA = home;
  }
  /** @type {string[]} */
  const args = [];
  const acp = !plan.nativeChoiceBridge;
  let command = plan.command;
  if (acp) {
    if (process.platform !== "darwin" || (plan.args.length && plan.command !== plan.node) || plan.effort)
      throw new Error("Invalid ACP launch");
    // ACP permissions alone cannot enforce a read-only workspace. Restrict the
    // process tree to writes in the private profile, without granting shell access.
    command = "/usr/bin/sandbox-exec";
    env.TMPDIR = home;
    const policy =
      '(version 1)(allow default)(deny file-write*)(allow file-write* (subpath (param "HOME")) (literal "/dev/null"))(deny process-exec* (require-not (literal (param "AGY"))))';
    args.push(
      "-D",
      "HOME=" + home,
      "-D",
      "AGY=" + plan.command,
      "-p",
      policy,
      plan.command,
      ...plan.args,
      "acp",
      "--sandbox",
    );
  } else {
    args.push(
      ...plan.args,
      "--print",
      "--input-format",
      "stream-json",
      "--output-format",
      "stream-json",
      "--sandbox",
      "--disable-slash-commands",
    );
    if (plan.model) args.push("--model", plan.model);
    if (plan.effort) args.push("--effort", plan.effort);
  }
  const app = spawn(command, args, {
    cwd: process.cwd(),
    env,
    windowsHide: true,
    shell: false,
    stdio: ["pipe", "pipe", "ignore"],
  });
  /** @type {Set<import("node:net").Socket>} */
  const sockets = new Set();
  /** @type {Set<string>} */
  const seenTurns = new Set();
  /** @type {import("node:net").Server | undefined} */
  let server;
  /** @type {string | undefined} */
  let threadId;
  /** @type {import("./agy-helper-state.cjs").AgyRun | undefined} */
  let run;
  /** @type {string | undefined} */
  let generation;
  let ready = false,
    closing = false,
    lastStep = -1,
    turnCount = 0;
  const startup = setTimeout(() => stop("未核验受控通道，只能手动启动"), acp ? 15000 : 4000);
  /** @param {string} reason */
  function stop(reason, refusal = "provider_acceptance_unavailable") {
    if (closing) return;
    closing = true;
    clearTimeout(startup);
    try {
      if (!ready) save("startup-refusal", { ...owner, reason: refusal });
      else {
        if (run)
          save(runFile(run.execution, "unconfirmed"), { threadId, turnId: run.turnId, inputSha256: run.inputSha256 });
        save("closed", owner);
      }
    } finally {
      for (const socket of sockets) socket.destroy();
      server?.close();
      app.stdin.destroy();
      if (app.exitCode === null && app.signalCode === null) {
        app.kill();
        const kill = setTimeout(() => app.kill("SIGKILL"), 1500);
        kill.unref();
        app.once("exit", () => clearTimeout(kill));
      }
      log(reason);
    }
  }
  /** @param {unknown} frame */
  const send = (frame) => app.stdin.write(JSON.stringify(frame) + "\n");
  /** @param {import("./dispatch-helper-protocol.cjs").ExecutionBinding} execution */
  const executionFields = ({ vaultId, taskId, runId, attempt, dispatchId, sessionBinding: b }) => [
    vaultId,
    taskId,
    runId,
    attempt,
    dispatchId,
    b.machineId,
    b.sessionId,
    b.coreId,
    b.coreAddress,
    b.processGeneration,
    b.provider,
    b.nativeSessionId,
  ];
  /** @param {import("./dispatch-helper-protocol.cjs").ExecutionBinding | null | undefined} e */
  const sameExecution = (e) =>
    run && e?.sessionBinding && hash(executionFields(e)) === hash(executionFields(run.execution));
  /**
   * @param {import("./dispatch-helper-protocol.cjs").ExecutionBinding} e
   * @param {string} name
   */
  const runFile = (e, name) => "run-" + hash(executionFields(e)) + "-" + name;
  /** @param {import("./dispatch-helper-protocol.cjs").SubmitCommand | null | undefined} command */
  function submit(command) {
    if (command == null) throw new TypeError("Invalid submit command");
    const { execution, input, resultMode } = command;
    const b = execution?.sessionBinding;
    if (
      !ready ||
      closing ||
      run ||
      !validText(input, 64000) ||
      execution?.vaultId !== vaultId ||
      b?.provider !== "agy" ||
      b.machineId !== machineId ||
      b.sessionId !== sessionId ||
      b.coreId !== coreId ||
      b.coreAddress !== address ||
      b.nativeSessionId !== threadId ||
      !validId(b.processGeneration) ||
      (generation && generation !== b.processGeneration) ||
      ![execution.taskId, execution.runId, execution.dispatchId].every((value) => validText(value, 256)) ||
      !Number.isSafeInteger(execution.attempt) ||
      execution.attempt < 1 ||
      (resultMode !== undefined && resultMode !== "allow_no_update")
    )
      return;
    const intent = runFile(execution, "intent");
    if (statSync(path.join(directory, intent + ".json"), { throwIfNoEntry: false })) return;
    if (!unchanged()) return stop("启动配置已变化");
    generation = b.processGeneration;
    const inputSha256 = createHash("sha256").update(input).digest("hex");
    const clientId = sign("message", [executionFields(execution), inputSha256]);
    save(intent, { execution, inputSha256, clientId, resultMode });
    save("state", { ...owner, busy: true, generation });
    run = { execution, inputSha256, input, clientId, resultMode, questions: new Set(), accepted: false, response: "" };
    if (acp) {
      run.response = "";
      return rpc(clientId, "session/prompt", { sessionId: threadId, prompt: [{ type: "text", text: input }] });
    }
    send({ event: "user", client_message_id: clientId, message: { content: input } });
  }
  /** @param {import("./agy-helper-state.cjs").AgyRun} active */
  function accept(active) {
    if (active.accepted) return;
    const { turnId, execution, inputSha256 } = active;
    save(runFile(execution, "receipt"), { id: hash([threadId, turnId]), execution, inputSha256, nativeTurnId: turnId });
    active.accepted = true;
    log("已核验本轮受理");
  }
  /**
   * @param {import("./agy-helper-state.cjs").AgyTurnFrame} payload
   * @param {import("./agy-helper-state.cjs").AgyRun} active
   */
  function question(payload, active) {
    const { request_id: id, question: text, options } = payload;
    if (
      active.question ||
      active.stop ||
      active.questions.size >= 32 ||
      !validId(id) ||
      active.questions.has(id) ||
      !validText(text, 8000) ||
      !Array.isArray(options) ||
      options.length < 2 ||
      options.length > 8 ||
      !options.every((option) => validText(option, 512)) ||
      new Set(options).size !== options.length
    )
      return;
    const { turnId, execution } = active;
    accept(active);
    active.questions.add(id);
    const nativeRequestId = "agy-request-" + hash([threadId, turnId, id]);
    const requestId = "agy-question-" + hash([nativeRequestId, executionFields(execution)]);
    const receiptId = "agy-" + hash(["question", requestId]);
    const receipt = {
      version: 1,
      kind: "question",
      execution,
      receiptId,
      payload: { mode: "native_deferred", nativeRequestId, requestId, requestVersion: 1, text, options },
    };
    save("report-" + receiptId, { threadId, turnId, receipt });
    active.question = { id, options, nativeRequestId, requestId };
    log("等待回答");
  }
  /** @param {import("./dispatch-helper-protocol.cjs").AnswerCommand} command */
  function nativeAnswer({ execution, requestId, requestVersion, nativeRequestId, replyId, answer, operation }) {
    if (closing || !run || !sameExecution(execution) || run.stop || !run.question) return "stale";
    const q = run.question;
    if (q.requestId !== requestId || requestVersion !== 1 || q.nativeRequestId !== nativeRequestId) return "stale";
    if (!validText(replyId, 256) || !q.options.includes(answer)) return "unsupported";
    const fingerprint = hash([
      ...executionFields(execution),
      requestId,
      requestVersion,
      nativeRequestId,
      replyId,
      answer,
    ]);
    if (q.fingerprint) return q.fingerprint === fingerprint ? "unknown" : "stale";
    if (operation === "answer.inspect") return "not_sent";
    save("answer-write-" + nativeRequestId, { fingerprint });
    q.fingerprint = fingerprint;
    q.answer = answer;
    send({
      event: "control_response",
      response: { conversation_id: threadId, turn_id: run.turnId, request_id: q.id, answer, reply_id: replyId },
    });
    q.replyId = replyId;
    return "unknown";
  }
  /** @param {import("./dispatch-helper-protocol.cjs").StopCommand} command */
  function nativeStop({ execution, stopId, operation }) {
    if (closing || !run || !sameExecution(execution)) return "stale";
    if (!run.accepted) return "unknown";
    if (!validText(stopId, 256)) return "unsupported";
    const fingerprint = hash([...executionFields(execution), stopId]);
    if (run.stop) return run.stop === fingerprint ? "unknown" : "stale";
    if (operation === "stop.inspect") return "not_sent";
    save(runFile(execution, "stop-write"), { fingerprint, threadId, turnId: run.turnId });
    run.stop = fingerprint;
    send({
      event: "control_request",
      request: { subtype: "interrupt", conversation_id: threadId, turn_id: run.turnId, request_id: fingerprint },
    });
    return "unknown";
  }
  /** @param {import("node:net").Socket} socket */
  function authorize(socket) {
    sockets.add(socket);
    socket.once("close", () => sockets.delete(socket));
    socket.on("error", () => socket.destroy());
    // Only the first frame is needed to authenticate the endpoint. The second frame binds the input to that nonce.
    socket.setTimeout(10_000, () => socket.destroy());
    socket.setEncoding("utf8");
    /** @type {string | undefined} */
    let nonce,
      received = false;
    let buffer = "";
    socket.on("data", (chunk) => {
      buffer += chunk;
      if (buffer.length > 400_000) return socket.destroy();
      const end = buffer.indexOf("\n");
      if (end === -1) return;
      if (end !== buffer.length - 1) return socket.destroy();
      const frame = buffer.slice(0, end);
      buffer = "";
      if (!nonce) {
        if (!digest.test(frame)) return socket.destroy();
        nonce = frame;
        return socket.write(sign("ready", nonce) + "\n");
      }
      if (received) return socket.destroy();
      received = true;
      /** @type {import("./agy-helper-state.cjs").AgyControlEnvelope | null | undefined} */
      let envelope;
      try {
        envelope = JSON.parse(frame);
      } catch {
        return socket.end();
      }
      if (envelope && authentic(envelope.mac, sign("input", [nonce, envelope.data]))) {
        const data = envelope.data;
        const operation = data?.operation;
        const answerOperation = operation === "answer.submit" || operation === "answer.inspect";
        if (
          data &&
          (data.operation === "answer.submit" ||
            data.operation === "answer.inspect" ||
            data.operation === "stop.submit" ||
            data.operation === "stop.inspect")
        ) {
          let status;
          try {
            status =
              data.operation === "answer.submit" || data.operation === "answer.inspect"
                ? nativeAnswer(data)
                : nativeStop(data);
          } catch {
            status = "unknown";
            if (operation === "answer.submit") stop("无法核验原生回答");
          }
          return socket.end(
            JSON.stringify({
              status,
              mac: sign(answerOperation ? "answer-response" : "stop-response", [nonce, status]),
            }) + "\n",
          );
        }
        try {
          submit(data);
        } catch {
          stop("本轮受理待核实");
        }
      }
      socket.end();
    });
  }

  // Stock AGY only documents init/step_update/result. An independently verified
  // bridge must add correlated turns, deferred choices and a cancellable turn.
  // Never infer any of those from a prompt, an echoed user step, or EOF.
  /** @param {import("./agy-helper-state.cjs").ConversationFields | null | undefined} data */
  function conversation(data) {
    if (!data || typeof data !== "object") return;
    if (data.conversation_id !== undefined && data.session_id !== undefined && data.conversation_id !== data.session_id)
      return;
    return data.conversation_id ?? data.session_id;
  }
  /**
   * @param {string} id
   * @param {string} method
   * @param {unknown} params
   */
  const rpc = (id, method, params) => send({ jsonrpc: "2.0", id, method, params });
  /** @type {import("./agy-helper-state.cjs").AcpPending} */
  let pending = "initialize";
  /** @param {import("./agy-helper-state.cjs").AcpFrame | null | undefined} frame */
  function receiveAcp(frame) {
    if (frame?.jsonrpc !== "2.0") return stop("ACP 协议错误");
    const { id, method, params, result, error } = frame;
    if (method !== undefined) {
      // No filesystem, terminal or permission capability was granted to the agent.
      if (id !== undefined) {
        if (method === "session/request_permission")
          return send({ jsonrpc: "2.0", id, result: { outcome: { outcome: "cancelled" } } });
        return send({ jsonrpc: "2.0", id, error: { code: -32601, message: "Method not found" } });
      }
      if (
        method !== "session/update" ||
        !run ||
        params?.sessionId !== threadId ||
        params?.update?.sessionUpdate !== "agent_message_chunk"
      )
        return;
      const chunk = params.update.content;
      if (chunk?.type !== "text" || typeof chunk.text !== "string" || run.response.length + chunk.text.length > 64000)
        return stop("无法核验 ACP 回复");
      run.response += chunk.text;
      return;
    }
    if (pending) {
      if (id !== pending) return stop("ACP 握手不匹配");
      if (error?.code === -32000) return stop("AGY 独立账户未登录", "agy_login_required");
      if (error || !result) return stop("ACP 会话不可用");
      if (pending === "initialize") {
        if (result.protocolVersion !== 1 || !result.agentCapabilities) return stop("ACP 版本不匹配");
        pending = "new";
        return rpc(pending, "session/new", { cwd: realpathSync(process.cwd()), mcpServers: [] });
      }
      if (pending === "new") {
        if (!validId(result.sessionId)) return stop("ACP 会话标识无效");
        threadId = result.sessionId;
        if (plan.model && result.models?.currentModelId !== plan.model) {
          if (!result.models?.availableModels?.some((m) => m.modelId === plan.model)) return stop("AGY 模型不可用");
          pending = "model";
          return rpc(pending, "session/set_model", { sessionId: threadId, modelId: plan.model });
        }
      }
      pending = null;
      return listenForControl();
    }
    // Exactly one prompt in flight. Only its correlated RPC result proves the
    // turn, never an update, local write, echoed prompt or process exit.
    if (!run || id !== run.clientId) return;
    const stopReason = result?.stopReason;
    if (
      error ||
      !result ||
      typeof stopReason !== "string" ||
      !["end_turn", "max_tokens", "max_turn_requests", "refusal", "cancelled"].includes(stopReason)
    )
      return stop("ACP 回合未确认");
    if (result.sessionId !== undefined && result.sessionId !== threadId) return stop("ACP 会话不匹配");
    if (run.response.trim() === run.input.trim()) return stop("ACP 仅回显输入");
    if (stopReason === "end_turn" && !validText(run.response, 64000) && run.resultMode !== "allow_no_update")
      return stop("ACP 未返回有效内容");
    run.turnId = id;
    accept(run);
    /** @type {import("./agy-helper-state.cjs").AgyCompletion} */
    const done = {
      threadId,
      turnId: id,
      status: stopReason === "end_turn" ? "completed" : stopReason === "cancelled" ? "interrupted" : "failed",
    };
    if (done.status === "completed") {
      if (validText(run.response, 64000)) done.message = run.response;
      else done.noUpdate = true;
    }
    save(runFile(run.execution, "completed"), done);
    save("state", { ...owner, busy: false, generation });
    run = undefined;
    log("收到 ACP 本轮终态");
  }
  /** @param {import("./agy-helper-state.cjs").AgyIncomingFrame | null | undefined} frame */
  function receive(frame) {
    if (acp) return receiveAcp(frame);
    if (frame == null) throw new TypeError("Invalid AGY event");
    if (!threadId) {
      const init = frame.init;
      const capabilities = init?.capabilities;
      const session = conversation(frame);
      if (
        frame.event !== "init" ||
        !validId(session) ||
        !init ||
        !capabilities ||
        capabilities.correlated_turns !== true ||
        capabilities.deferred_choice !== true ||
        capabilities.cancel_turn !== true ||
        capabilities.terminal_result !== true ||
        init.permission_mode !== "read-only" ||
        typeof init.cwd !== "string" ||
        !path.isAbsolute(init.cwd) ||
        path.relative(realpathSync(init.cwd), realpathSync(process.cwd())) !== ""
      )
        return stop("缺少受控协议，只能手动启动");
      threadId = session;
      listenForControl();
      return;
    }
    if (frame.event === "init") return stop("会话标识已改变");
    if (!run || !ready || closing) return;
    const { event } = frame;
    const p =
      event === "control_request"
        ? frame.request
        : event === "control_response"
          ? frame.response
          : event === "result"
            ? frame.result
            : event === "step_update"
              ? frame.step_update
              : null;
    if (
      !p ||
      conversation(p) !== threadId ||
      !validId(p.turn_id) ||
      ((frame.conversation_id !== undefined || frame.session_id !== undefined) && conversation(frame) !== threadId) ||
      (frame.turn_id !== undefined && frame.turn_id !== p.turn_id)
    )
      return;
    if (event === "step_update") {
      if (typeof p.step_index !== "number" || !Number.isSafeInteger(p.step_index) || p.step_index < 0) return;
      if (p.step_type === "user_input") {
        if (
          run.turnId ||
          p.state !== "DONE" ||
          p.step_index <= lastStep ||
          p.client_message_id !== run.clientId ||
          seenTurns.has(p.turn_id)
        )
          return;
        run.turnId = p.turn_id;
        seenTurns.add(p.turn_id);
        run.userStep = lastStep = p.step_index;
        return;
      }
      if (p.turn_id !== run.turnId || p.step_index <= (run.userStep ?? Number.NaN) || p.step_index < lastStep) return;
      lastStep = p.step_index;
      if (p.step_type === "agent_response" && (p.state === "ACTIVE" || p.state === "DONE") && !run.accepted) {
        if (run.responseStep !== p.step_index) {
          run.responseStep = p.step_index;
          run.response = "";
        }
        if (p.text_delta !== undefined) {
          if (typeof p.text_delta !== "string" || run.response.length + p.text_delta.length > 64000)
            return stop("无法核验回复");
          run.response += p.text_delta;
        }
        // A streamed echo may span many deltas. A prefix alone proves nothing.
        if (validText(run.response, 64000) && !run.input.trim().startsWith(run.response.trim())) accept(run);
      }
      return;
    }
    const { turnId, execution } = run;
    if (p.turn_id !== turnId) return;
    if (event === "control_request" && p.subtype === "ask_user") return question(p, run);
    if (!run.accepted) return;
    if (event === "control_response") {
      const q = run.question;
      if (
        !q?.fingerprint ||
        p.request_id !== q.id ||
        p.reply_id !== q.replyId ||
        p.status !== "accepted" ||
        p.answer !== q.answer
      )
        return;
      save("answer-ack-" + q.fingerprint, { fingerprint: q.fingerprint, turnId });
      run.question = undefined;
      return;
    }
    if (event !== "result" || p.num_turns !== turnCount + 1) return;
    /** @type {import("./agy-helper-state.cjs").AgyCompletion} */
    const done = { threadId, turnId };
    if (p.status === "SUCCESS") {
      if (run.question) return;
      done.status = "completed";
      if (validText(p.response, 64000)) done.message = p.response;
      else if (p.response === "" && run.resultMode === "allow_no_update") done.noUpdate = true;
    } else if (p.status === "ERROR") done.status = "failed";
    else if (p.status === "CANCELLED") {
      if (run.stop && p.request_id !== run.stop) return;
      done.status = "interrupted";
      if (run.stop) done.stop = run.stop;
    } else return;
    save(runFile(execution, "completed"), done);
    save("state", { ...owner, busy: done.status === "interrupted", generation });
    turnCount++;
    run = undefined;
    log("收到本轮终态");
    if (done.status === "interrupted") stop("执行已中断");
  }

  function listenForControl() {
    // Long launch paths (including macOS TMPDIR) need a short, private directory for sun_path.
    const local = path.join(directory, "control.sock");
    const socketDir = !windows && Buffer.byteLength(local) > 103 ? mkdtempSync("/tmp/huhu-agy-") : undefined;
    const socket = windows ? undefined : path.join(socketDir ?? directory, "control.sock");
    const listener = createServer(authorize);
    server = listener;
    if (socketDir) {
      listener.once("close", () => {
        try {
          rmdirSync(socketDir);
        } catch (error) {
          if (
            error == null ||
            (typeof error !== "object" && typeof error !== "function") ||
            !("code" in error) ||
            error.code !== "ENOENT"
          )
            throw error;
        }
      });
    }
    listener.once("error", () => stop("控制通道不可用"));
    listener.listen(socket ?? "\\\\.\\pipe\\huhu-agy-" + sign("socket", 1), () => {
      if (closing) return listener.close();
      try {
        if (socket) chmodSync(socket, 0o600);
        save("state", { ...owner, busy: false });
        save("thread", { ...owner, threadId, ...(socket && { socket }) });
        clearTimeout(startup);
        ready = true;
        log("受控通道就绪");
      } catch {
        stop("无法保存会话归属");
      }
    });
  }
  app.once("error", () => stop("无法启动 AGY"));
  app.once("close", () => stop("AGY 已退出"));
  app.stdin.on("error", () => stop("输入通道已关闭"));
  app.stdout.on("error", () => stop("输出通道已关闭"));
  let buffer = "";
  app.stdout.setEncoding("utf8").on("data", (chunk) => {
    if (closing) return;
    try {
      buffer += chunk;
      let end;
      while (!closing && (end = buffer.indexOf("\n")) !== -1) {
        if (end > 1024 * 1024) return stop("协议帧过长");
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 1);
        /** @type {import("./agy-helper-state.cjs").AgyIncomingFrame | null} */
        const frame = JSON.parse(line);
        receive(frame);
      }
      if (buffer.length > 1024 * 1024) stop("协议帧过长");
    } catch {
      stop("无法核验协议事件");
    }
  });
  if (acp) rpc("initialize", "initialize", { protocolVersion: 1, clientCapabilities: {} });
  process.once("SIGINT", () => stop("会话已关闭"));
  process.once("SIGTERM", () => stop("会话已关闭"));
  if (!windows) process.once("SIGHUP", () => stop("会话已关闭"));
}
try {
  main(process.argv[2]);
} catch {
  process.stderr.write("HUHU AGY: 受控会话不可用\n");
  process.exitCode = 1;
}
