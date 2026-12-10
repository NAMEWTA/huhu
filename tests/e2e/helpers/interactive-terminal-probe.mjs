import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { setTimeout as delay } from "node:timers/promises";

const { stdin, stdout, stderr, env } = process;
const synthetic = env.HUHU_AGENT_FIXTURE_SECRET ?? "";
const emit = (text) => stdout.write(text);
const stty = (...args) => execFileSync("/usr/bin/stty", args, { encoding: "utf8", stdio: ["inherit", "pipe", "inherit"] }).trim();

if (process.argv[2] === "--version" || process.argv[2] === "--help") {
  console.log("fixture agent 0.0.0");
} else {
  process.exitCode = await run();
}

async function run() {
  const tty = [stdin, stdout, stderr].map((stream) => stream.isTTY === true);
  const terminalState = stty("-g");
  const plain = env.HUHU_AGENT_FIXTURE_PLAIN;
  const facts = {
    tty,
    pid: process.pid,
    detached: 0,
    plainMatched: plain === "fixture-ordinary",
    secretMatched: createHash("sha256").update(synthetic).digest("hex") === env.HUHU_AGENT_FIXTURE_SHA,
  };
  if (env.HUHU_AGENT_FIXTURE_SPAWN === "1") {
    const descendant = spawn("/bin/sleep", ["60"], { detached: true, stdio: "ignore" });
    if (!descendant.pid) return 33;
    facts.detached = descendant.pid;
    descendant.unref();
  }
  const record = (event) => {
    const { columns = 0, rows = 0 } = stdout;
    appendFileSync(env.HUHU_AGENT_FIXTURE_PROOF, JSON.stringify({ ...facts, event, columns, rows }) + "\n", { mode: 0o600 });
  };
  const resize = () => record("resized");
  stdout.on("resize", resize);
  const deadline = setTimeout(
    () => {
      stty(terminalState);
      process.exit(36);
    },
    synthetic ? 30_000 : 90_000,
  );
  try {
    if (synthetic) {
      stdin.setRawMode(true);
      record("ready");
      // Keep the existing protection scenario's split write, with no value in the proof.
      const half = Math.floor(synthetic.length / 2);
      emit("fixture:redact " + synthetic.slice(0, half));
      await delay(25);
      emit(synthetic.slice(half) + "\r\nfixture:ready\r\n");
      for await (const bytes of stdin.iterator({ destroyOnReturn: false })) {
        if (bytes.length !== 1 || bytes[0] !== 113) return 35;
        record("input");
        return 17;
      }
      return 35;
    }
    stty("icanon", "echo", "isig");
    record("ready");
    emit("fixture:environment " + plain + "\nfixture:command> ");
    return await ordinaryInput(record);
  } finally {
    clearTimeout(deadline);
    stdout.off("resize", resize);
    if (stdin.isRaw) stdin.setRawMode(false);
    stdin.pause();
    stty(terminalState);
  }
}

async function ordinaryInput(record) {
  const lines = createInterface({ input: stdin, terminal: false, crlfDelay: Infinity });
  const interrupt = () => {
    record("interrupt");
    emit("\nfixture:interrupt-accepted\nfixture:command> ");
  };
  process.on("SIGINT", interrupt);
  let quiet = false;
  try {
    for await (const line of lines) {
      if (quiet) {
        quiet = false;
        stty("echo");
        if (line !== "fixture-quiet-input") return 35;
        record("quiet");
        emit("\nfixture:quiet-accepted\n");
      } else if (line === "hide") {
        quiet = true;
        stty("-echo");
        emit("fixture:no-echo> ");
      } else if (line === "q") {
        record("input");
        return 17;
      } else if (line === "fixture-keyboard" || line === "fixture-paste") {
        const action = line === "fixture-keyboard" ? "keyboard" : "paste";
        record(action);
        emit("fixture:" + action + "-accepted\n");
      } else {
        return 35;
      }
    }
    return 35;
  } finally {
    lines.close();
    process.off("SIGINT", interrupt);
  }
}
