import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { HuhuError } from "@huhu/contracts";
import { workbenchBaselineChanged } from "./workbench-baseline.js";

function ordinaryGitEnvironment(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  // Same repository-location boundary as GitRunner. The direct child is only
  // Git's interactive verify transaction; it never receives a transport or user input.
  for (const name of [
    "GIT_DIR",
    "GIT_COMMON_DIR",
    "GIT_WORK_TREE",
    "GIT_INDEX_FILE",
    "GIT_OBJECT_DIRECTORY",
    "GIT_ALTERNATE_OBJECT_DIRECTORIES",
    "GIT_NAMESPACE",
  ])
    delete env[name];
  return {
    ...env,
    GIT_TERMINAL_PROMPT: "0",
    GIT_OPTIONAL_LOCKS: "0",
    GIT_NO_LAZY_FETCH: "1",
    GIT_NO_REPLACE_OBJECTS: "1",
    LC_ALL: "C",
  };
}

/** Git's own prepared verify transaction holds both HEAD and the current referent.
 * No ref changes are requested. Abort releases the verification locks. */
export async function withHeadVerification<T>(
  root: string,
  oid: string,
  emptyHooks: string,
  signal: AbortSignal | undefined,
  use: (assertHeld: () => void) => Promise<T>,
): Promise<T> {
  if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u.test(oid)) throw workbenchBaselineChanged();
  signal?.throwIfAborted();
  // A verification-only ref transaction must not run extra user ref hooks for
  // an index-only operation. This command-only empty hooks path never changes config.
  const child = spawn("git", ["-C", root, "-c", "core.hooksPath=" + emptyHooks, "update-ref", "--stdin"], {
    env: ordinaryGitEnvironment(),
    windowsHide: true,
    stdio: ["pipe", "pipe", "pipe"],
  });
  const lines = createInterface({ input: child.stdout });
  const reader = lines[Symbol.asyncIterator]();
  let closed = false;
  let failed = false;
  let prepared = false;
  let ending = false;
  const exited = new Promise<number | null>((resolve) => {
    child.once("close", (code) => {
      closed = true;
      resolve(code);
    });
  });
  child.on("error", () => {
    failed = true;
  });
  child.stdin.on("error", () => {
    failed = true;
  });
  child.stderr.resume();
  let hardTimeout: ReturnType<typeof setTimeout> | undefined;
  const abandon = () => {
    if (closed || ending) return;
    failed = true;
    ending = true;
    // Git can release its own verification locks, even if cancellation arrived
    // while prepare was in flight. Force termination only if graceful EOF fails.
    if (!child.stdin.destroyed && child.stdin.writable) child.stdin.end("abort\n");
    else child.kill();
    hardTimeout = setTimeout(() => {
      if (!closed) child.kill();
    }, 5_000);
  };
  const timeout = setTimeout(() => {
    if (ending) {
      failed = true;
      if (!closed) child.kill();
    } else abandon();
  }, 60_000);
  signal?.addEventListener("abort", abandon, { once: true });
  const unable = () =>
    new HuhuError("VERSION_CONFLICT", "Git 引用正在变化或无法建立可核验事务，请刷新后再试。", { retryable: false });
  const command = async (input: string, expected: string) => {
    signal?.throwIfAborted();
    if (failed || closed || ending) throw unable();
    child.stdin.write(input);
    const line = await reader.next();
    signal?.throwIfAborted();
    if (line.done || line.value !== expected || failed) throw unable();
  };
  const assertHeld = () => {
    signal?.throwIfAborted();
    if (closed || failed || ending || !prepared || child.exitCode !== null) throw unable();
  };
  try {
    await command("start\n", "start: ok");
    // verify HEAD dereferences it and locks HEAD itself as well as its
    // current branch; a separate symref-verify for that branch conflicts in Git.
    await command("verify HEAD " + oid + "\nprepare\n", "prepare: ok");
    prepared = true;
    const result = await use(assertHeld);
    assertHeld();
    await command("abort\n", "abort: ok");
    prepared = false;
    ending = true;
    child.stdin.end();
    if ((await exited) !== 0) throw unable();
    return result;
  } finally {
    if (!closed && !ending) {
      ending = true;
      if (prepared && !child.stdin.destroyed) child.stdin.end("abort\n");
      else child.stdin.end();
    }
    await exited;
    clearTimeout(timeout);
    clearTimeout(hardTimeout);
    signal?.removeEventListener("abort", abandon);
    lines.close();
  }
}
