"use strict";

const { spawn } = require("node:child_process");
const { createHash, createHmac, randomUUID, timingSafeEqual } = require("node:crypto");
const {
  chmodSync,
  closeSync,
  mkdtempSync,
  openSync,
  readFileSync,
  readSync,
  realpathSync,
  renameSync,
  rmdirSync,
  rmSync,
  lstatSync,
  writeFileSync,
} = require("node:fs");
const { createServer } = require("node:net");
const path = require("node:path");
const { isDeepStrictEqual } = require("node:util");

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

const digest = /^[0-9a-f]{64}$/;
/**
 * @param {unknown} id
 * @returns {id is string}
 */
const validId = (id) => typeof id === "string" && /^[\w.:-]{1,256}$/.test(id);
/** @param {unknown} values */
const hash = (values) => createHash("sha256").update(JSON.stringify(values)).digest("hex");
/** @param {string} file */
const fileStamp = (file) => {
  const s = lstatSync(file, { bigint: true });
  if (!s.isFile() || realpathSync(file) !== file) throw Error("file changed");
  return hash([file, String(s.dev), String(s.ino), String(s.size), String(s.mtimeNs), String(s.ctimeNs)]);
};
/** @param {string} file */
const privatePath = (file, directory = false) => {
  const s = lstatSync(file, { bigint: true });
  if (
    (directory ? !s.isDirectory() : !s.isFile()) ||
    realpathSync(file) !== file ||
    (process.platform !== "win32" && (Number(s.uid) !== process.getuid?.() || (s.mode & 0o077n) !== 0n))
  )
    throw Error("unsafe control path");
  return [file, String(s.dev), String(s.ino), String(s.birthtimeNs)];
};
/**
 * @param {string} file
 * @param {string} data
 */
const write = (file, data) => writeFileSync(file, data, { mode: 0o600, flag: "wx", flush: true });
/**
 * @param {string} root
 * @param {string} file
 */
const within = (root, file) => {
  const rel = path.relative(root, file);
  return !path.isAbsolute(rel) && rel !== ".." && !rel.startsWith(".." + path.sep);
};

/** @param {string | undefined} file */
function main(file) {
  if (file === undefined) throw Error();
  const directory = path.dirname(file);
  const address = process.env.HC_TERMINAL_ID;
  if (!validId(address) || !path.isAbsolute(file) || path.basename(file) !== "launch.json") throw Error();
  privatePath(directory, true);
  privatePath(file);
  const key = path.join(directory, "key");
  privatePath(key);
  const secret = readFileSync(key, "utf8");
  /**
   * @param {string} purpose
   * @param {unknown} data
   */
  const sign = (purpose, data) =>
    createHmac("sha256", Buffer.from(secret, "hex"))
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
  /** @type {import("./claude-dispatch-helper-types.cjs").LaunchEnvelope} */
  const { data, mac } = JSON.parse(readFileSync(file, "utf8"));
  if (!digest.test(secret) || !authentic(mac, sign("launch", data))) throw Error();
  const { identity, plan, threadId } = data;
  const { vaultId, machineId, attempt } = identity;
  const { runs, home, config, command, node, helper } = plan;
  const root = path.dirname(runs);
  const owner = { attempt, address, pid: process.pid };
  if (directory !== path.join(runs, hash([vaultId, machineId, attempt])) || !validId(threadId)) throw Error();
  write(path.join(directory, "helper-started"), String(process.pid));
  /** @param {string} name */
  const artifact = (name) => path.join(directory, name + ".json");
  /**
   * @param {string} name
   * @param {unknown} value
   */
  const save = (name, value) => {
    const temp = path.join(directory, randomUUID() + ".tmp");
    write(temp, JSON.stringify({ data: value, mac: sign(name, value) }));
    renameSync(temp, artifact(name));
  };
  function unchanged() {
    return (
      hash([root, home, config, runs].map((p) => privatePath(p, true))) === plan.directories &&
      fileStamp(command) === plan.binaryStamp &&
      fileStamp(helper) === plan.helperStamp &&
      fileStamp(node) === plan.nodeStamp
    );
  }
  const windows = process.platform === "win32";
  /** @type {Set<import("node:net").Socket>} */
  const sockets = new Set();
  /** @type {Set<string>} */
  const nonces = new Set();
  /** @type {import("node:net").Server | undefined} */
  let server;
  /** @type {import("node:child_process").ChildProcessByStdio<import("node:stream").Writable, import("node:stream").Readable, null> | undefined} */
  let app;
  let ready = false,
    closing = false;
  const startup = setTimeout(() => stop("claude_initialize_timeout"), 15000);
  function stop(reason = "claude_protocol_failed") {
    if (closing) return;
    closing = true;
    clearTimeout(startup);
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
    if (!ready) {
      process.exitCode = 1;
      save("startup-refusal", { ...owner, reason: validId(reason) ? reason : "claude_protocol_failed" });
    } else save("closed", owner);
  }
  /** @param {unknown} packet */
  const send = (packet) => {
    if (closing || !app || !app.stdin.writable) throw Error("stream closed");
    app.stdin.write(JSON.stringify(packet) + "\n");
  };
  function listen() {
    // Long launch paths (including macOS TMPDIR) need a short, private directory for sun_path.
    const local = path.join(directory, "agent.sock");
    const dir = !windows && Buffer.byteLength(local) > 103 ? mkdtempSync("/tmp/huhu-claude-") : undefined;
    const socket = windows ? undefined : path.join(dir ?? directory, "agent.sock");
    server = createServer(authorize);
    if (dir)
      server.once("close", () => {
        try {
          rmdirSync(dir);
        } catch {
          /* socket may already be gone */
        }
      });
    server.once("error", () => stop("claude_socket_unavailable"));
    server.listen(socket ?? "\\\\.\\pipe\\huhu-claude-" + sign("socket", 1), () => {
      if (closing) return;
      try {
        if (socket) chmodSync(socket, 0o600);
        save("thread", { ...owner, threadId, ...(socket && { socket }) });
        ready = true;
        clearTimeout(startup);
      } catch {
        stop("claude_thread_not_saved");
      }
    });
  }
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
  /**
   * @param {import("./dispatch-helper-protocol.cjs").ExecutionBinding} execution
   * @param {string} name
   */
  const runFile = (execution, name) => "run-" + hash(executionFields(execution)) + "-" + name;

  // The process owns one conversation. Never infer a second submission from missing output.
  /** @type {import("./claude-dispatch-helper-types.cjs").ActiveTurn | undefined} */
  let turn;
  /** @type {string | undefined} */
  let generation;
  /** @type {Set<string>} */
  const seen = new Set();
  /** @type {Set<string>} */
  const seenRequests = new Set();
  /** @type {Set<string>} */
  const seenQuestions = new Set();
  /** @param {import("./dispatch-helper-protocol.cjs").ExecutionBinding | null | undefined} execution */
  const sameExecution = (execution) =>
    turn && execution?.sessionBinding && hash(executionFields(execution)) === turn.scope;
  /** @param {import("./dispatch-helper-protocol.cjs").SubmitCommand} command */
  function submit({ execution, input, resultMode }) {
    const b = execution?.sessionBinding;
    if (
      !ready ||
      closing ||
      turn ||
      !validText(input, 64000) ||
      (resultMode !== undefined && resultMode !== "allow_no_update") ||
      execution?.vaultId !== vaultId ||
      b?.machineId !== machineId ||
      b.sessionId !== identity.sessionId ||
      b.coreId !== identity.coreId ||
      b.coreAddress !== address ||
      b.provider !== "claude" ||
      b.nativeSessionId !== threadId ||
      !validId(b.processGeneration) ||
      (generation && generation !== b.processGeneration) ||
      !Number.isSafeInteger(execution.attempt) ||
      execution.attempt < 1 ||
      ![execution.runId, execution.taskId, execution.dispatchId].every((v) => validText(v, 256))
    )
      return;
    const name = runFile(execution, "intent");
    if (lstatSync(artifact(name), { throwIfNoEntry: false })) return;
    if (!unchanged()) return stop("claude_configuration_changed");
    const id = randomUUID();
    const inputSha256 = createHash("sha256").update(input).digest("hex");
    generation = b.processGeneration;
    save("generation", hash([generation]));
    save(name, { execution, inputSha256, turnId: id, resultMode });
    save("active", { threadId, turnId: id });
    turn = {
      id,
      execution,
      inputSha256,
      resultMode,
      scope: hash(executionFields(execution)),
      echo: false,
      accepted: false,
      tools: new Map(),
      parents: new Set([id]),
      questions: new Map(),
    };
    send({
      type: "user",
      uuid: id,
      session_id: threadId,
      parent_tool_use_id: null,
      message: { role: "user", content: input },
    });
  }

  // Ordinary SDK control frames lack a session field. Only a tool already seen on the
  // active root assistant message can supply the missing association.
  /** @param {import("./claude-dispatch-helper-types.cjs").FrameAssociation} event */
  function belongs(event) {
    return (
      (event.session_id === undefined || event.session_id === threadId) &&
      event.parent_tool_use_id == null &&
      [event.parent_message_id, event.parentUuid, event.parent_uuid].every((id) => id == null || turn?.parents.has(id))
    );
  }
  /** @param {import("./claude-dispatch-helper-types.cjs").EventFrame} event */
  function assistant(event) {
    const current = turn;
    if (!current) return;
    const msg = event.message;
    const explicitParent = [event.parent_message_id, event.parentUuid, event.parent_uuid].includes(current.id);
    if (
      (!current.echo && !explicitParent) ||
      msg?.role !== "assistant" ||
      event.error ||
      !validId(msg.id) ||
      !Array.isArray(msg.content)
    )
      return;
    /**
     * @param {import("./claude-dispatch-helper-types.cjs").ContentBlock} t
     * @returns {t is import("./claude-dispatch-helper-types.cjs").ToolUse}
     */
    const isToolUse = (t) => t.type === "tool_use" && validId(t.id) && validId(t.name);
    const tools = msg.content.filter(isToolUse);
    if (!tools.length && !msg.content.some((t) => t.type === "text" && validText(t.text, 64000))) return;
    const ids = [msg.id, ...(event.uuid ? [event.uuid] : [])];
    if (ids.some((id) => !validId(id) || (seen.has(id) && !current.parents.has(id)))) return;
    for (const id of ids) {
      seen.add(id);
      current.parents.add(id);
    }
    if (!current.accepted) {
      save(runFile(current.execution, "receipt"), {
        id: hash([threadId, current.id]),
        execution: current.execution,
        inputSha256: current.inputSha256,
        nativeTurnId: current.id,
      });
      current.accepted = true;
    }
    for (const tool of tools) {
      if (seen.has(tool.id)) continue;
      seen.add(tool.id);
      current.tools.set(tool.id, { tool, ids });
    }
  }
  /** @param {import("./claude-dispatch-helper-types.cjs").DeferredQuestion} q */
  function removeQuestion(q) {
    if (!turn) throw Error("turn unavailable");
    turn.questions.delete(q.nativeRequestId);
    rmSync(artifact(q.file), { force: true });
  }
  /** @param {import("./claude-dispatch-helper-types.cjs").EventFrame} event */
  function user(event) {
    const current = turn;
    if (!current) return;
    if (event.message?.role !== "user") return;
    const content = event.message.content;
    if (event.uuid === current.id) {
      const first = Array.isArray(content) && content.length === 1 ? content[0] : undefined;
      if (Array.isArray(content) && content.length === 1 && first == null) throw Error("text block unavailable");
      const text = first?.type === "text" ? first.text : content;
      if (typeof text === "string" && createHash("sha256").update(text).digest("hex") === current.inputSha256)
        current.echo = true;
      return;
    }
    if (!current.accepted || !Array.isArray(content)) return;
    for (const block of content) {
      if (block.type !== "tool_result") continue;
      for (const q of current.questions.values()) {
        if (q.tool.id !== block.tool_use_id || !q.response) continue;
        const { fingerprint, deny, answer } = q.response;
        const value = typeof block.content === "string" ? block.content : JSON.stringify(block.content ?? "");
        if (deny === (block.is_error === true) && (q.tool.name !== "AskUserQuestion" || value.includes(answer)))
          save("answer-ack-" + fingerprint, { fingerprint });
        removeQuestion(q);
      }
    }
  }
  /** @param {import("./claude-dispatch-helper-types.cjs").EventFrame} event */
  function result(event) {
    const current = turn;
    if (!current) return;
    if (!current.accepted || !validId(event.uuid) || seen.has(event.uuid)) return;
    const interrupted =
      ["aborted_streaming", "aborted_tools", "interrupted"].includes(event.terminal_reason ?? "") ||
      event.subtype === "interrupted";
    if (!interrupted && event.subtype !== "success" && !event.subtype?.startsWith("error_")) return;
    seen.add(event.uuid);
    const status = interrupted
      ? "interrupted"
      : event.subtype === "success" && event.is_error === false
        ? "completed"
        : "failed";
    const message = status === "completed" && validText(event.result, 64000) ? event.result : undefined;
    const allowEmpty =
      current.resultMode === "allow_no_update" && typeof event.result === "string" && !event.result.trim();
    save(runFile(current.execution, "completed"), { threadId, turnId: current.id, status, message, allowEmpty });
    for (const q of current.questions.values()) removeQuestion(q);
    rmSync(artifact("active"), { force: true });
    seenQuestions.clear();
    turn = undefined;
  }

  /**
   * @param {string} requestId
   * @param {string | undefined} toolId
   * @param {import("./claude-dispatch-helper-types.cjs").ToolInput} [updatedInput]
   */
  function reply(requestId, toolId, updatedInput) {
    const response = updatedInput
      ? { behavior: "allow", updatedInput, toolUseID: toolId }
      : { behavior: "deny", message: "Huhu declined this operation.", toolUseID: toolId };
    send({ type: "control_response", response: { subtype: "success", request_id: requestId, response } });
  }
  /** @param {unknown} file */
  function readStamp(file) {
    try {
      if (
        !validText(file, 2048) ||
        /[\r\n]/.test(file) ||
        !path.isAbsolute(file) ||
        !within(realpathSync(process.cwd()), file) ||
        within(root, file) ||
        within(config, file)
      )
        return null;
      return fileStamp(file);
    } catch {
      return null;
    }
  }
  /**
   * @param {import("./claude-dispatch-helper-types.cjs").ToolUse} tool
   * @returns {import("./claude-dispatch-helper-types.cjs").Prompt | undefined}
   */
  function promptFor(tool) {
    if (tool.name === "Read") {
      const file = tool.input?.file_path;
      const stamp = readStamp(file);
      if (stamp && typeof file === "string")
        return { text: "允许 Claude Code 本次读取 " + file + "？", options: ["允许一次", "拒绝"], stamp };
    }
    if (tool.name === "AskUserQuestion") {
      const items = tool.input?.questions;
      if (
        !Array.isArray(items) ||
        items.length !== 1 ||
        (tool.input?.answers && Object.keys(tool.input.answers).length)
      )
        return;
      const item = items[0];
      if (!item) throw Error("question unavailable");
      const { question: text, multiSelect, options } = item;
      if (multiSelect || !validText(text, 4000) || !Array.isArray(options) || options.length < 2 || options.length > 8)
        return;
      const labels = options.map((o) => o?.label);
      /**
       * @param {unknown} label
       * @returns {label is string}
       */
      const isLabel = (label) => validText(label, 512);
      if (labels.every(isLabel) && new Set(labels).size === labels.length) return { text, options: labels };
    }
  }
  /** @param {import("./claude-dispatch-helper-types.cjs").EventFrame} event */
  function request(event) {
    const { request_id: rpc, request: req } = event;
    if (!validId(rpc) || !req || !belongs(req) || seenRequests.has(rpc)) return;
    const toolId = req.tool_use_id;
    const current = turn;
    const source = toolId === undefined ? undefined : current?.tools.get(toolId);
    const deny = () => reply(rpc, toolId);
    seenRequests.add(rpc);
    if (
      !current?.accepted ||
      current.stop ||
      req.subtype !== "can_use_tool" ||
      !source ||
      req.tool_name !== source.tool.name ||
      !isDeepStrictEqual(req.input, source.tool.input) ||
      (req.assistant_message &&
        (!belongs(req.assistant_message) ||
          [req.assistant_message.uuid, req.assistant_message.message?.id].some(
            (id) => id != null && !source.ids.includes(id),
          ))) ||
      [req.parent_message_id, event.parent_message_id].some(
        (id) => id != null && id !== current.id && !source.ids.includes(id),
      )
    )
      return deny();
    const { tool } = source;
    const questionId = req.question_id ?? tool.input?.questions?.[0]?.id ?? tool.id;
    if (!validId(questionId)) return deny();
    const questionKey = hash([current.id, questionId]);
    if (source.requested || seenQuestions.has(questionKey)) return;
    source.requested = true;
    seenQuestions.add(questionKey);
    const prompt = promptFor(tool);
    if (!prompt || current.questions.size) return deny();
    const nativeRequestId = "claude-request-" + hash([threadId, current.id, rpc, toolId]);
    const requestId = "claude-question-" + hash([nativeRequestId, questionId, prompt.text, prompt.options]);
    const payload = {
      mode: "native_deferred",
      requestId,
      requestVersion: 1,
      nativeRequestId,
      text: prompt.text,
      options: prompt.options,
    };
    const receipt = {
      version: 1,
      receiptId: "claude-" + hash([current.scope, requestId]),
      execution: current.execution,
      kind: "question",
      payload,
    };
    const file = "question-" + hash([requestId]);
    save(file, { threadId, turnId: current.id, receipt });
    current.questions.set(nativeRequestId, { rpc, file, tool, nativeRequestId, requestId, prompt });
  }
  /** @param {import("./dispatch-helper-protocol.cjs").AnswerCommand} command */
  function nativeAnswer({ execution, requestId, requestVersion, nativeRequestId, replyId, answer, operation }) {
    if (closing || !turn || !sameExecution(execution) || turn.stop) return "stale";
    const q = turn.questions.get(nativeRequestId);
    if (!q || requestVersion !== 1 || requestId !== q.requestId) return "stale";
    if (!validText(replyId, 256) || !q.prompt.options.includes(answer)) return "unsupported";
    const fingerprint = hash([
      ...executionFields(execution),
      requestId,
      requestVersion,
      nativeRequestId,
      replyId,
      answer,
    ]);
    if (q.response) return q.response.fingerprint === fingerprint ? "unknown" : "stale";
    const { tool, prompt } = q;
    if (operation === "answer.inspect") return "not_sent";
    if (!unchanged() || (prompt.stamp && readStamp(tool.input?.file_path) !== prompt.stamp)) {
      reply(q.rpc, tool.id);
      removeQuestion(q);
      return "stale";
    }
    const deny = tool.name === "Read" && answer === "拒绝";
    const updatedInput = tool.name === "Read" ? tool.input : { ...tool.input, answers: { [prompt.text]: answer } };
    save("answer-write-" + nativeRequestId, { fingerprint });
    q.response = { fingerprint, deny, answer };
    reply(q.rpc, tool.id, deny ? undefined : updatedInput);
    return "unknown";
  }
  /** @param {import("./dispatch-helper-protocol.cjs").StopCommand} command */
  function nativeStop({ execution, stopId, operation }) {
    if (closing || !turn || !sameExecution(execution)) return "stale";
    if (!turn.accepted) return "unknown";
    if (!validText(stopId, 256)) return "unsupported";
    const fingerprint = hash([...executionFields(execution), stopId]);
    if (turn.stop) return turn.stop === fingerprint ? "unknown" : "stale";
    if (operation === "stop.inspect") return "not_sent";
    save(runFile(execution, "stop-write"), { fingerprint, threadId, turnId: turn.id });
    turn.stop = fingerprint;
    for (const q of turn.questions.values()) removeQuestion(q);
    send({
      type: "control_request",
      request_id: hash([threadId, turn.id, fingerprint]),
      request: { subtype: "interrupt" },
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
    let nonce;
    let buffer = "";
    let consumed = false;
    socket.on("data", (chunk) => {
      if (consumed) return socket.destroy();
      buffer += chunk;
      if (buffer.length > 400_000) return socket.destroy();
      const end = buffer.indexOf("\n");
      if (end === -1) return;
      if (end !== buffer.length - 1) return socket.destroy();
      const frame = buffer.slice(0, end);
      buffer = "";
      if (!nonce) {
        if (!digest.test(frame) || nonces.has(frame)) return socket.destroy();
        nonces.add(frame);
        nonce = frame;
        return socket.write(sign("ready", nonce) + "\n");
      }
      consumed = true;
      /** @type {import("./claude-dispatch-helper-types.cjs").CommandEnvelope | undefined} */
      let envelope;
      try {
        envelope = JSON.parse(frame);
      } catch {
        return socket.end();
      }
      const command = envelope?.data;
      if (command && authentic(envelope?.mac, sign("input", [nonce, command]))) {
        const operation = command.operation;
        const answerOperation = operation === "answer.submit" || operation === "answer.inspect";
        const stopOperation = operation === "stop.submit" || operation === "stop.inspect";
        if (answerOperation || stopOperation) {
          let status;
          try {
            status = answerOperation ? nativeAnswer(command) : nativeStop(command);
          } catch {
            status = "unknown";
            if (operation === "answer.submit") stop("native answer could not be confirmed");
          }
          return socket.end(
            JSON.stringify({
              status,
              mac: sign(answerOperation ? "answer-response" : "stop-response", [nonce, status]),
            }) + "\n",
          );
        }
        try {
          submit(command);
        } catch {
          stop("turn acceptance is unconfirmed");
        }
      }
      socket.end();
    });
  }

  const initId = randomUUID();
  let initialized = false;
  /** @param {import("./claude-dispatch-helper-types.cjs").EventFrame | null | undefined} event */
  function processEvent(event) {
    if (!event || closing || !belongs(event)) return;
    if (!initialized && event.type === "control_response" && event.response?.request_id === initId) {
      if (event.response.subtype !== "success") return stop("claude_initialize_rejected");
      initialized = true;
      return listen();
    }
    if (event.type === "control_request") return request(event);
    if (!turn) return;
    if (event.type === "control_cancel_request") {
      if (validId(event.request_id)) seenRequests.add(event.request_id);
      for (const q of turn.questions.values()) if (q.rpc === event.request_id) removeQuestion(q);
      return;
    }
    if (event.session_id !== threadId) return;
    if (event.type === "user") user(event);
    if (event.type === "assistant") assistant(event);
    if (event.type === "result") result(event);
  }

  try {
    if (
      realpathSync(__filename) !== helper ||
      realpathSync(process.execPath) !== node ||
      !unchanged() ||
      executableSha256(command) !== plan.binarySha256
    )
      return stop("claude_configuration_changed");
    /** @type {NodeJS.ProcessEnv} */
    const env = {
      HOME: home,
      USERPROFILE: home,
      CLAUDE_CONFIG_DIR: config,
      PATH: process.env.PATH,
      DISABLE_AUTOUPDATER: "1",
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
    };
    if (windows) for (const k of ["SystemRoot", "WINDIR", "TEMP", "TMP", "COMSPEC", "PATHEXT"]) env[k] = process.env[k];
    const settings = { disableAllHooks: true, fastMode: plan.fast, permissions: { ask: ["Read"] } };
    const args = [
      ...plan.args,
      "--print",
      "--input-format",
      "stream-json",
      "--output-format",
      "stream-json",
      "--verbose",
      "--session-id",
      threadId,
      "--replay-user-messages",
      "--permission-prompt-tool",
      "stdio",
      "--permission-mode",
      "default",
      "--setting-sources",
      "",
      "--settings",
      JSON.stringify(settings),
      "--strict-mcp-config",
      "--tools",
      "Read,AskUserQuestion",
      "--disable-slash-commands",
      "--no-session-persistence",
    ];
    if (plan.model) args.push("--model", plan.model);
    if (plan.effort) args.push("--effort", plan.effort);
    app = spawn(command, args, { env, windowsHide: true, shell: false, stdio: ["pipe", "pipe", "ignore"] });
    for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.once(signal, () => stop());
    app.once("error", () => stop("claude_spawn_failed"));
    app.once("close", () => stop("claude_exited"));
    app.stdin.once("error", () => stop("claude_stream_closed"));
    app.stdout.once("error", () => stop("claude_stream_closed"));
    let buffer = "";
    app.stdout.setEncoding("utf8").on("data", (chunk) => {
      try {
        buffer += chunk;
        let end;
        while ((end = buffer.indexOf("\n")) >= 0) {
          if (end > 4_000_000) return stop("claude_frame_too_large");
          const line = buffer.slice(0, end).trim();
          buffer = buffer.slice(end + 1);
          if (line) processEvent(JSON.parse(line));
        }
        if (buffer.length > 4_000_000) stop("claude_frame_too_large");
      } catch {
        stop("claude_invalid_event");
      }
    });
    send({ type: "control_request", request_id: initId, request: { subtype: "initialize", hooks: {} } });
  } catch {
    stop("claude_start_failed");
  }
}
try {
  main(process.argv[2]);
} catch {
  process.exitCode = 1;
}
