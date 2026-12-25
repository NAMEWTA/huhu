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
  writeFileSync,
} = require("node:fs");
const { createServer } = require("node:net");
const { stripVTControlCharacters } = require("node:util");
const path = require("node:path");
const { createInterface } = require("node:readline");

const tool = "huhu_ask_user";
const ready = "huhu-pi-choice-v1";
/**
 * @param {unknown} value
 * @param {number} limit
 * @returns {value is string}
 */
const validText = (value, limit) =>
  typeof value === "string" && value.length <= limit && /\S/.test(value) && value.isWellFormed();
/**
 * @param {unknown} question
 * @param {unknown} options
 * @returns {options is string[]}
 */
function validChoice(question, options) {
  return (
    validText(question, 8000) &&
    Array.isArray(options) &&
    options.length >= 2 &&
    options.length <= 8 &&
    options.every((v) => validText(v, 512)) &&
    new Set(options).size === options.length
  );
}

// Loaded explicitly by Pi with extension discovery and all built-in tools disabled.
// The same file is the standalone control process. No Pi SDK dependency in the host.
/** @param {import("./pi-dispatch-types.cjs").PiChoiceExtension} pi */
module.exports = function registerChoice(pi) {
  pi.registerTool({
    name: tool,
    label: "Ask the user",
    description: "Ask the user one non-sensitive multiple-choice question. Never request secrets or permissions.",
    parameters: {
      type: "object",
      additionalProperties: false,
      required: ["question", "options"],
      properties: {
        question: { type: "string", minLength: 1, maxLength: 8000 },
        options: {
          type: "array",
          minItems: 2,
          maxItems: 8,
          uniqueItems: true,
          items: { type: "string", maxLength: 512 },
        },
      },
    },
    executionMode: "sequential",
    async execute(_id, { question, options }, signal, _update, ctx) {
      if (!validChoice(question, options)) throw new Error("Invalid choice");
      const value = await ctx.ui.select(question, options, { signal });
      if (typeof value !== "string" || !options.includes(value)) throw new Error("Choice cancelled");
      return { content: [{ type: "text", text: value }], details: {} };
    },
  });
  pi.on("session_start", (_event, ctx) => {
    const active = pi.getActiveTools();
    // oxlint-disable-next-line huhu-scheduling/no-direct-notification-fallback -- Pi extension API ctx.ui.notify, not Huhu plan notification
    if (active.length === 1 && active[0] === tool) ctx.ui.notify(ready);
  });
};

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
  process.umask(0o077);
  if (file === undefined) throw new TypeError("Missing Pi launch file");
  /** @type {import("./pi-dispatch-types.cjs").PiLaunch} */
  const config = JSON.parse(readFileSync(file, "utf8"));
  const { plan } = config;
  const directory = path.dirname(file);
  const address = process.env.HC_TERMINAL_ID;
  const owner = { attempt: config.attempt, address, pid: process.pid };
  const windows = process.platform === "win32";
  const digest = /^[a-f0-9]{64}$/;
  const id = /^[A-Za-z0-9._-]{1,128}$/;
  /** @type {import("./pi-dispatch-types.cjs").PiRun | undefined} */
  let run;
  /** @type {string | undefined} */
  let generation;
  /** @type {string | undefined} */
  let threadId;
  /** @type {import("node:net").Server | undefined} */
  let server;
  /** @type {import("node:child_process").ChildProcessByStdio<import("node:stream").Writable, import("node:stream").Readable, null> | undefined} */
  let app;
  /** @type {NodeJS.Timeout | undefined} */
  let startup;
  /** @type {NodeJS.Timeout | undefined} */
  let watchdog;
  let closing = false,
    bridge = false,
    listening = false;
  /** @type {Set<import("node:net").Socket>} */
  const sockets = new Set();
  // Keep stdio RPC private. Only project confirmed events as inert terminal text.
  let sequence = 0;
  /** @param {string} text */
  function project(text) {
    const safe = stripVTControlCharacters(text).replace(/\p{Cc}/gu, (char) => (char === "\n" ? char : " "));
    process.stdout.write("[Pi " + ++sequence + "] " + safe + "\n");
  }
  process.stdout.on("error", stop);
  /** @type {Set<string>} */
  const seenRequests = new Set();
  /** @type {Set<string>} */
  const answers = new Set();
  /**
   * @param {unknown} value
   * @returns {value is string}
   */
  const validId = (value) => typeof value === "string" && id.test(value);
  /** @param {unknown} values */
  const hash = (values) => createHash("sha256").update(JSON.stringify(values)).digest("hex");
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
  /** @param {import("./dispatch-helper-protocol.cjs").ExecutionBinding | null | undefined} execution */
  const sameExecution = (execution) =>
    execution?.sessionBinding &&
    run?.execution &&
    JSON.stringify(executionFields(execution)) === JSON.stringify(executionFields(run?.execution));
  /**
   * @param {import("./dispatch-helper-protocol.cjs").ExecutionBinding} execution
   * @param {string} name
   */
  const runFile = (execution, name) => "run-" + hash(executionFields(execution)) + "-" + name;

  const key = Buffer.from(config.secret, "hex");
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

  if (
    ![config.vaultId, config.machineId, config.sessionId, config.coreId, config.attempt, address].every(validId) ||
    !digest.test(config.secret)
  )
    return;
  /** @param {string} name */
  const exists = (name) => !!lstatSync(path.join(directory, name + ".json"), { throwIfNoEntry: false });
  /**
   * @param {string} name
   * @param {unknown} data
   */
  function save(name, data) {
    if (exists(name)) throw new Error("Duplicate control artifact");
    const target = path.join(directory, name + ".json");
    writeFileSync(target + ".tmp", JSON.stringify({ data, mac: sign(name, data) }), {
      flag: "wx",
      mode: 0o600,
      flush: true,
    });
    renameSync(target + ".tmp", target);
  }
  /** @param {string} reason */
  function refuse(reason) {
    if (!listening && !closing) save("startup-refusal", { ...owner, reason });
    stop();
  }
  function stop() {
    if (closing) return;
    closing = true;
    clearTimeout(startup);
    clearTimeout(watchdog);
    for (const socket of sockets) socket.destroy();
    server?.close();
    const child = app;
    if (child && child.exitCode === null && !child.signalCode) {
      child.stdin.destroy();
      child.kill();
      setTimeout(() => {
        if (child.exitCode === null && !child.signalCode) child.kill("SIGKILL");
      }, 1500).unref();
    }
    if (listening) save("closed", owner);
  }

  /** @param {string} dir */
  function safeDirectory(dir) {
    const stat = lstatSync(dir);
    return (
      path.isAbsolute(dir) &&
      stat.isDirectory() &&
      !path.relative(realpathSync(dir), dir) &&
      (windows || (process.getuid !== undefined && stat.uid === process.getuid() && !(stat.mode & 0o077)))
    );
  }
  function isolated() {
    const root = path.dirname(plan.sessions);
    const scope = hash([config.vaultId, config.machineId, config.attempt]);
    const child = path.relative(root, plan.home);
    const first = (child.split(path.sep)[0] ?? "").toLowerCase();
    return (
      !!child &&
      !path.isAbsolute(child) &&
      !["..", "pi-sessions", "pi-controls"].includes(first) &&
      plan.sessions === path.join(root, "pi-sessions") &&
      config.sessionDir === path.join(plan.sessions, scope) &&
      directory === path.join(root, "pi-controls", scope) &&
      [root, plan.home, plan.sessions, config.sessionDir, path.dirname(directory), directory].every(safeDirectory)
    );
  }
  function unchanged() {
    return (
      plan.files.every(([name, expected]) => {
        const stat = lstatSync(name, { bigint: true, throwIfNoEntry: false });
        if (!stat) return expected === null;
        return (
          stat.isFile() &&
          realpathSync(name) === name &&
          hash([
            name,
            String(stat.dev),
            String(stat.ino),
            String(stat.size),
            String(stat.mtimeNs),
            String(stat.ctimeNs),
          ]) === expected
        );
      }) &&
      executableSha256(plan.executable) === plan.binarySha256 &&
      executableSha256(__filename) === plan.helperSha256
    );
  }

  // An attempt is single-use even if a supervisor relaunches this command after a crash.
  writeFileSync(path.join(directory, "started"), String(process.pid), { flag: "wx", mode: 0o600, flush: true });
  try {
    if (!isolated()) return refuse("controlled_home_unsafe");
    if (!unchanged()) return refuse("provider_binary_changed");
  } catch {
    return refuse("launch_configuration_changed");
  }

  /** @type {NodeJS.ProcessEnv} */
  const env = {
    HOME: plan.home,
    USERPROFILE: plan.home,
    PI_CODING_AGENT_DIR: plan.home,
    PI_CODING_AGENT_SESSION_DIR: config.sessionDir,
    PI_SKIP_VERSION_CHECK: "1",
  };
  if (plan.command === plan.node) env.ELECTRON_RUN_AS_NODE = "1";
  for (const name of ["PATH", "SystemRoot", "WINDIR", "TEMP", "TMP", "LANG"]) env[name] = process.env[name];
  /** @type {string[]} */
  const args = [
    ...plan.args,
    "--mode",
    "rpc",
    "--session-dir",
    config.sessionDir,
    "--agent-dir",
    plan.home,
    "--no-mcp",
    "--no-extensions",
    "--extension",
    plan.helper,
    "--no-builtin-tools",
    "--tools",
    tool,
    "--no-skills",
    "--no-themes",
    "--no-context-files",
    "--no-prompt-templates",
  ];
  if (plan.model) args.push("--model", plan.model);
  if (plan.effort) args.push("--thinking", plan.effort);
  app = spawn(plan.command, args, { env, windowsHide: true, cwd: process.cwd(), stdio: ["pipe", "pipe", "ignore"] });
  const rpcApp = app;
  const disconnected = () => refuse("pi_rpc_unavailable");
  app.once("error", disconnected).once("close", disconnected);
  app.stdin.on("error", disconnected);
  app.stdout.on("error", disconnected);
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
  process.once("SIGHUP", stop);
  startup = setTimeout(disconnected, 20000);
  /** @param {unknown} message */
  const send = (message) => rpcApp.stdin.write(JSON.stringify(message) + "\n");

  // Pi 1.10 associates IDs with commands only. Use one outstanding prompt, fence
  // every turn with get_state and require the actual user message in that turn.
  /** @type {{ phase: import("./pi-dispatch-types.cjs").PiStatePhase; id: string } | undefined} */
  let stateRequest;
  /** @param {import("./pi-dispatch-types.cjs").PiStatePhase} phase */
  function getState(phase) {
    stateRequest = { phase, id: hash([phase, config.attempt, run?.promptId]) };
    send({ id: stateRequest.id, type: "get_state" });
  }
  /** @param {import("./pi-dispatch-types.cjs").PiRpcEvent} event */
  function response(event) {
    if (stateRequest && event.id === stateRequest.id && event.command === "get_state") {
      const { phase } = stateRequest;
      stateRequest = undefined;
      const state = event.data;
      if (
        event.success !== true ||
        !state ||
        !validId(state.sessionId) ||
        state.isStreaming !== false ||
        state.isCompacting !== false ||
        state.pendingMessageCount !== 0 ||
        (threadId && state.sessionId !== threadId)
      )
        return refuse("pi_rpc_protocol_unsupported");
      const model = state.model;
      if (
        !model ||
        !validText(model.id, 512) ||
        (plan.model && ![model.id, model.provider + "/" + model.id].includes(plan.model)) ||
        (plan.effort && state.thinkingLevel !== plan.effort)
      )
        return refuse("pi_model_unavailable");
      if (phase === "startup") {
        if (!bridge) return refuse("pi_choice_bridge_unavailable");
        threadId = state.sessionId;
        return listenForControl();
      }
      if (phase === "before") {
        if (!isolated() || !unchanged()) return stop();
        if (!run) throw new Error("Missing active Pi run");
        const message = run.input;
        delete run.input;
        run.sent = true;
        return send({ type: "prompt", id: run.promptId, message });
      }
      return finish();
    }
    if (!run?.sent || run.started || event.id !== run.promptId || event.command !== "prompt") return;
    if (
      event.success !== true ||
      event.data?.disposition !== "started" ||
      (event.data.sessionId !== undefined && event.data.sessionId !== threadId)
    )
      return stop();
    run.started = true;
  }
  /** @param {import("./dispatch-helper-protocol.cjs").SubmitCommand} command */
  function submit({ execution, input, resultMode }) {
    if (
      closing ||
      !listening ||
      run ||
      !validText(input, 64000) ||
      (resultMode !== undefined && resultMode !== "allow_no_update")
    )
      return;
    const b = execution?.sessionBinding;
    if (
      !b ||
      execution.vaultId !== config.vaultId ||
      b.machineId !== config.machineId ||
      b.provider !== "pi" ||
      b.sessionId !== config.sessionId ||
      b.coreId !== config.coreId ||
      b.coreAddress !== address ||
      b.nativeSessionId !== threadId ||
      !validId(b.processGeneration) ||
      (generation && generation !== b.processGeneration) ||
      exists(runFile(execution, "intent"))
    )
      return;
    if (!generation) {
      generation = b.processGeneration;
      save("generation", { processGeneration: generation });
    }
    const inputSha256 = createHash("sha256").update(input).digest("hex");
    const promptId = hash([config.attempt, threadId, executionFields(execution), inputSha256]);
    save(runFile(execution, "intent"), { promptId, inputSha256, resultMode });
    run = { execution, input, inputSha256, promptId, resultMode };
    watchdog = setTimeout(stop, 20000);
    getState("before");
  }
  /** @param {import("./pi-dispatch-types.cjs").PiMessage} message */
  function accept(message) {
    if (!run) throw new Error("Missing active Pi run");
    if (!run.agent || !run.turn || run.turnId) return stop();
    const content = message.content;
    const text =
      Array.isArray(content) && content.length === 1 && content[0]?.type === "text" ? content[0].text : content;
    if (!validText(text, 64000) || createHash("sha256").update(text).digest("hex") !== run.inputSha256) return stop();
    clearTimeout(watchdog);
    const { execution, promptId, inputSha256 } = run;
    const nativeTurnId = hash([threadId, promptId, message.timestamp]);
    run.turnId = nativeTurnId;
    save(runFile(execution, "receipt"), { id: hash([threadId, nativeTurnId]), execution, inputSha256, nativeTurnId });
    project("已受理，正在执行");
  }
  function finish() {
    clearTimeout(watchdog);
    if (!run) throw new Error("Missing active Pi run");
    const { execution, turnId, aborted, last, resultMode } = run;
    /** @type {import("./pi-dispatch-types.cjs").PiCompletion} */
    const completion = { threadId, turnId, status: "completed" };
    if (aborted || last?.stopReason === "aborted") completion.status = "interrupted";
    else if (last?.stopReason === "error") completion.status = "failed";
    else if (last?.stopReason === "stop" && Array.isArray(last.content)) {
      const parts = last.content.filter((c) => c.type === "text").map((c) => c.text);
      const message = parts.join("\n");
      if (parts.every((v) => typeof v === "string") && validText(message, 64000)) completion.message = message;
      else if (!message.trim() && resultMode === "allow_no_update") completion.withoutFinal = true;
    }
    save(runFile(execution, "completed"), completion);
    project(
      completion.message ??
        (completion.status === "interrupted"
          ? "执行已中断"
          : completion.status === "failed"
            ? "执行失败"
            : completion.withoutFinal
              ? "本轮无更新"
              : "本轮结束，结果待核实"),
    );
    run = undefined;
    if (completion.status === "interrupted") stop();
  }

  /** @param {import("./pi-dispatch-types.cjs").PiRpcEvent} event */
  function ui(event) {
    const { method, id: rpcId, title, options } = event;
    if (method === "notify") {
      if (!threadId && event.message === ready) bridge = true;
      return;
    }
    if (!validId(rpcId)) return stop();
    if (seenRequests.has(rpcId)) {
      if (run?.call && run.question?.rpcId !== rpcId) return stop();
      return;
    }
    if (seenRequests.size >= 128) return stop();
    seenRequests.add(rpcId);
    const call = run?.call;
    if (
      !run?.turnId ||
      run.stopping ||
      run.settled ||
      !call ||
      run.question ||
      method !== "select" ||
      event.timeout !== undefined ||
      event.isSecret ||
      event.password ||
      !validText(title, 8000) ||
      !validChoice(title, options) ||
      !call.args ||
      title !== call.args.question ||
      JSON.stringify(options) !== JSON.stringify(call.args.options)
    ) {
      return send({ type: "extension_ui_response", id: rpcId, cancelled: true });
    }
    const { execution, turnId } = run;
    const key = hash([config.attempt, executionFields(execution), threadId, turnId, call.toolCallId, rpcId]);
    /** @type {import("./pi-dispatch-types.cjs").PiQuestionPayload} */
    const payload = {
      mode: "native_deferred",
      requestId: "pi-question-" + key,
      requestVersion: 1,
      nativeRequestId: "pi-request-" + key,
      text: title,
      options,
    };
    const receipt = { version: 1, receiptId: "pi-" + key, execution, kind: "question", payload };
    run.question = { rpcId, payload, key };
    save("report-" + receipt.receiptId, { threadId, turnId, rpcId, receipt });
    project("请在任务中回答\n" + title + "\n" + options.map((value, index) => index + 1 + ". " + value).join("\n"));
  }
  /** @param {import("./dispatch-helper-protocol.cjs").AnswerCommand} command */
  function nativeAnswer({ execution, operation, requestId, requestVersion, nativeRequestId, replyId, answer }) {
    const fingerprint = hash([
      ...executionFields(execution),
      requestId,
      requestVersion,
      nativeRequestId,
      replyId,
      answer,
    ]);
    if (answers.has(fingerprint)) return "accepted";
    const q = run?.question;
    if (
      closing ||
      !q ||
      !run ||
      !sameExecution(execution) ||
      run.stopping ||
      run.settled ||
      requestId !== q.payload.requestId ||
      requestVersion !== q.payload.requestVersion ||
      nativeRequestId !== q.payload.nativeRequestId
    )
      return "stale";
    if (!validText(replyId, 256) || !q.payload.options.includes(answer)) return "unsupported";
    if (q.fingerprint) return fingerprint === q.fingerprint ? "unknown" : "stale";
    if (operation === "answer.inspect") return "not_sent";
    save("answer-write-" + q.key, { fingerprint });
    q.fingerprint = fingerprint;
    q.answer = answer;
    send({ type: "extension_ui_response", id: q.rpcId, value: answer });
    return "unknown";
  }
  /** @param {import("./pi-dispatch-types.cjs").PiRpcEvent} event */
  function toolEnd(event) {
    if (!run) throw new Error("Missing active Pi run");
    if (!run.call || event.toolCallId !== run.call.toolCallId || event.toolName !== tool) return;
    const q = run.question;
    const parts = event.result?.content;
    // extension_ui_response has no response of its own. Require consumption by this exact tool call.
    if (
      q?.fingerprint &&
      event.isError === false &&
      parts?.length === 1 &&
      parts[0]?.type === "text" &&
      parts[0].text === q.answer
    ) {
      save("answer-ack-" + q.fingerprint, { fingerprint: q.fingerprint });
      answers.add(q.fingerprint);
      project("已收到回答，继续执行");
    }
    if (q) save("resolved-pi-" + q.key, { fingerprint: q.key });
    run.question = undefined;
    run.call = undefined;
  }
  /** @param {import("./dispatch-helper-protocol.cjs").StopCommand} command */
  function nativeStop({ execution, stopId, operation }) {
    if (closing || !sameExecution(execution) || !run) return "stale";
    if (!run.turnId || run.settled) return "unknown";
    if (!validText(stopId, 256)) return "unsupported";
    const fingerprint = hash([...executionFields(execution), stopId]);
    if (run.stopping) return run.stopping === fingerprint ? "unknown" : "stale";
    if (operation === "stop.inspect") return "not_sent";
    save(runFile(execution, "stop-write"), { fingerprint, threadId, turnId: run.turnId });
    run.stopping = fingerprint;
    send({ type: "abort", id: fingerprint });
    const q = run.question;
    if (q && !q.fingerprint) send({ type: "extension_ui_response", id: q.rpcId, cancelled: true });
    watchdog = setTimeout(stop, 20000);
    return "unknown";
  }

  /** @param {import("./pi-dispatch-types.cjs").PiRpcEvent} event */
  function notice(event) {
    if (event.type === "response") return response(event);
    if (
      (event.sessionId !== undefined && event.sessionId !== threadId) ||
      (event.requestId !== undefined && event.requestId !== run?.promptId)
    )
      return;
    if (event.type === "extension_ui_request") return ui(event);
    if (!run?.started || run.settled) return;
    if (event.type === "agent_start") run.agent = true;
    if (event.type === "turn_start" && run.agent) run.turn = true;
    if (event.type === "message_start" && typeof event.message !== "string" && event.message?.role === "user")
      return accept(event.message);
    if (!run.turnId) return;
    if (
      event.type === "tool_execution_start" &&
      event.toolName === tool &&
      validText(event.toolCallId, 512) &&
      !run.call
    )
      run.call = event;
    if (event.type === "tool_execution_end") toolEnd(event);
    if (event.type === "message_end" && typeof event.message !== "string" && event.message?.role === "assistant")
      run.last = event.message;
    // agent_end can precede retries. Only agent_settled plus an idle matching session is terminal.
    if (event.type === "agent_settled" && typeof event.aborted === "boolean") {
      run.settled = true;
      run.aborted = event.aborted;
      clearTimeout(watchdog);
      watchdog = setTimeout(stop, 10000);
      getState("after");
    }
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
    let nonce;
    let used = false;
    let buffer = "";
    socket.on("data", (chunk) => {
      if (closing || used) return socket.destroy();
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
      used = true;
      /** @type {import("./pi-dispatch-types.cjs").PiControlEnvelope | undefined} */
      let envelope;
      try {
        envelope = JSON.parse(frame);
      } catch {
        return socket.end();
      }
      if (envelope && authentic(envelope.mac, sign("input", [nonce, envelope.data]))) {
        const command = envelope.data;
        const operation = command?.operation;
        const answerOperation = operation === "answer.submit" || operation === "answer.inspect";
        if (
          command &&
          (command.operation === "answer.submit" ||
            command.operation === "answer.inspect" ||
            command.operation === "stop.submit" ||
            command.operation === "stop.inspect")
        ) {
          let status;
          try {
            status =
              command.operation === "answer.submit" || command.operation === "answer.inspect"
                ? nativeAnswer(command)
                : nativeStop(command);
          } catch {
            status = "unknown";
            stop();
          }
          return socket.end(
            JSON.stringify({
              status,
              mac: sign(answerOperation ? "answer-response" : "stop-response", [nonce, status]),
            }) + "\n",
          );
        }
        try {
          if (!command) throw new Error("Missing Pi control command");
          submit(command);
        } catch {
          stop();
        }
      }
      socket.end();
    });
  }

  function listenForControl() {
    // Long launch paths (including macOS TMPDIR) need a short, private directory for sun_path.
    const local = path.join(directory, "control.sock");
    const socketDir = !windows && Buffer.byteLength(local) > 103 ? mkdtempSync("/tmp/huhu-pi-") : undefined;
    const socket = windows ? undefined : path.join(socketDir ?? directory, "control.sock");
    server = createServer(authorize);
    if (socketDir) {
      server.once("close", () => {
        try {
          rmdirSync(socketDir);
        } catch (error) {
          if (typeof error !== "object" || error === null || !("code" in error) || error.code !== "ENOENT") throw error;
        }
      });
    }
    server.once("error", () => disconnected());
    server.listen(socket ?? "\\\\.\\pipe\\huhu-pi-" + sign("socket", 1), () => {
      try {
        if (closing) return;
        if (socket) chmodSync(socket, 0o600);
        save("thread", { ...owner, threadId, ...(socket && { socket }) });
        listening = true;
        project("已连接，等待任务");
        clearTimeout(startup);
      } catch {
        disconnected();
      }
    });
  }

  const lines = createInterface({ input: app.stdout, crlfDelay: Infinity });
  lines.on("line", (line) => {
    if (closing) return;
    try {
      notice(JSON.parse(line));
    } catch {
      refuse("pi_rpc_protocol_unsupported");
    }
  });
  lines.once("close", disconnected);
  getState("startup");
}
if (require.main === module) main(process.argv[2]);
