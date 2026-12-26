import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { createInterface } from "node:readline";

const { stdin, stdout, stderr, env } = process;
/** @param {string} text */
const emit = (text) => stdout.write(text);
/** @param {...string} args */
const stty = (...args) =>
  execFileSync("/usr/bin/stty", args, { encoding: "utf8", stdio: ["inherit", "pipe", "inherit"] }).trim();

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
    plainMatched: plain === "fixture-ordinary",
    hasCredentialVariable: Object.hasOwn(env, "HUHU_AGENT_FIXTURE_SECRET"),
  };
  const proof = env.HUHU_AGENT_FIXTURE_PROOF;
  if (proof === undefined) throw new Error("Missing owned terminal fixture proof");
  /** @param {string} event */
  const record = (event) => {
    const { columns = 0, rows = 0 } = stdout;
    appendFileSync(proof, JSON.stringify({ ...facts, event, columns, rows }) + "\n", {
      mode: 0o600,
    });
  };
  const resize = () => record("resized");
  stdout.on("resize", resize);
  const deadline = setTimeout(() => {
    stty(terminalState);
    process.exit(36);
  }, 90_000);
  try {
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

/** @param {(event:string) => void} record */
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
        emit("fixture:" + action + "-accepted\n" + line + "\n");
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
