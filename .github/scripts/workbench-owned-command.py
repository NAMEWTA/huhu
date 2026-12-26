"""Dedicated subreaper for the exact Linux hosted QA run; no elevation or global kill."""
import ctypes
import json
import os
import signal
import subprocess
import sys
import time
from pathlib import Path

def permitted(argv, product, entry, store, cwd, workspace, stage):
    # Exact original phase and fixed report path, no shell, no generic cleanup.
    a = "81ed9dc1d9374d785c8d5ae99cd5cb6b9af5c0e1"
    b = "51bb708c3c9afba8fa6f08689a234b6fe304677b"
    root = Path(product).parent
    reporter = str(workspace / ".github/scripts/workbench-a12-report.mjs")
    tests = "packages/kernel/test/search-confirmed-relative.test.ts"
    expected = {
        "create-product": (["git", "worktree", "add", "--detach", product, a], workspace),
        "pnpm-version": (["pnpm", "--version"], Path(product)),
        "pnpm-store": (["pnpm", "store", "path", store], Path(product)),
        "frozen-install-a": (["pnpm", "install", "--frozen-lockfile", store], Path(product)),
        "switch-b": (["git", "switch", "--detach", b], Path(product)),
        "frozen-install-b": (["pnpm", "install", "--frozen-lockfile", store], Path(product)),
        "vitest-version-b": (["pnpm", "exec", "vitest", "--version"], Path(product)),
        "b-confirmed-relative": (["pnpm", "exec", "vitest", "run", tests, "--maxWorkers=1", "--minWorkers=1",
            "--reporter=default", "--reporter=json", "--reporter=" + reporter,
            "--outputFile.json=" + str(root / "b-confirmed-relative.json")], Path(product)),
    }
    for label in ("a12dispatcha", "a12dispatchb"):
        expected[label] = (["node", str(entry), "--root", product, "--phase", "dispatcher",
            "--label", label, "--power", "unknown", "--idle", "shared",
            "--timeout-sec", "600", "--resource-budget", "10,3,40,10"], Path(product))
    return stage in expected and (argv, cwd) == expected[stage]

def main():
    if (os.environ.get("GITHUB_EVENT_NAME"), os.environ.get("GITHUB_REF"), os.environ.get("RUNNER_ENVIRONMENT")) != (
        "push", "refs/heads/qa/workbench-delivery-a12-dispatcher-original-pair-r3-20261225", "github-hosted"
    ):
        print("unexpected hosted guard context", file=sys.stderr); raise SystemExit(125)
    stop = Path(os.environ["HUHU_QA_STOP_FILE"])
    supervisor_receipt = Path(os.environ["HUHU_QA_SUPERVISOR_FILE"])
    own = os.getpid()
    reaped = 0
    child = None

    def finish(outcome, code, drained):
        # No raw subprocess output, argv, data, cgroup paths, credentials or PIDs.
        value = {
            "protocol": 1,
            "outcome": outcome,
            "exitCode": code,
            "rootExitCode": child.returncode if child is not None else None,
            "reaped": reaped,
            "drained": drained,
        }
        temporary = supervisor_receipt.with_suffix(".tmp")
        handle = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
        with os.fdopen(handle, "w") as stream:
            json.dump(value, stream)
            stream.write("\n")
        # A completed Vitest reporter owns its independent receipt. Neither
        # that file nor any previously created supervision proof may be replaced.
        try:
            os.link(temporary, supervisor_receipt, follow_symlinks=False)
        finally:
            temporary.unlink()
        raise SystemExit(code)
    stopping = False

    def stopped(_signum, _frame):
        nonlocal stopping
        stopping = True

    signal.signal(signal.SIGTERM, stopped)
    signal.signal(signal.SIGINT, stopped)
    libc = ctypes.CDLL(None, use_errno=True)
    parent = int(os.environ["HUHU_QA_SUPERVISOR_PARENT_PID"])
    if os.getppid() != parent:
        finish("interrupted-before-launch", 124, True)
    # Normal unprivileged parent/child lifecycle operations. If unavailable, do not run.
    if libc.prctl(36, 1, 0, 0, 0) or libc.prctl(1, signal.SIGTERM, 0, 0, 0):
        finish("setup-failed", 125, True)
    if os.getppid() != parent or stopping or stop.exists():
        finish("interrupted-before-launch", 124, True)
    membership = Path("/proc/self/cgroup").read_text()
    if Path(f"/proc/{parent}/cgroup").read_text() != membership:
        finish("setup-failed", 125, True)
    # Verify child-list and kernel-stable process handles before starting a command.
    Path(f"/proc/self/task/{own}/children").read_text()
    if not hasattr(os, "pidfd_open") or not hasattr(signal, "pidfd_send_signal"):
        finish("setup-failed", 125, True)
    fd = os.pidfd_open(own)
    os.close(fd)

    def identity(pid):
        try:
            fields = Path(f"/proc/{pid}/stat").read_text().rsplit(")", 1)[1].split()
            return int(fields[1]), int(fields[19])
        except (FileNotFoundError, ProcessLookupError):
            return None

    def descendants():
        # Follow only our actual child links, including threads that spawned a
        # child and any orphan reparented to this subreaper.
        found = {}
        pending = [own]
        while pending:
            parent_pid = pending.pop()
            try:
                threads = tuple(Path(f"/proc/{parent_pid}/task").iterdir())
            except FileNotFoundError:
                continue
            for thread in threads:
                try:
                    children = (thread / "children").read_text().split()
                except FileNotFoundError:
                    continue
                for raw in children:
                    pid = int(raw)
                    if pid in found or pid == own:
                        continue
                    current = identity(pid)
                    if current and current[0] == parent_pid:
                        found[pid] = current
                        pending.append(pid)
        return found

    def reap():
        nonlocal reaped
        # The subreaper owns orphaned children and must reap those already
        # exited before deciding that the root left a *live* descendant.
        # Only after Popen has collected the actual root to preserve its exit.
        if child.poll() is None:
            return False
        while True:
            try:
                pid, _ = os.waitpid(-1, os.WNOHANG)
            except ChildProcessError:
                # ECHILD is stronger than an empty /proc snapshot: no actual
                # direct child remains, and this process is the subreaper.
                return True
            if not pid:
                return False
            reaped += 1

    def drain():
        deadline = time.monotonic() + 5
        hard = time.monotonic() + 1
        while time.monotonic() < deadline:
            empty = reap()
            found = descendants()
            if empty and not found:
                return True
            for pid, expected in reversed(list(found.items())):
                # A numeric PID can be reused between ancestry observation and a
                # signal. Pin the actual kernel process, then repeat identity proof.
                try:
                    handle = os.pidfd_open(pid)
                except ProcessLookupError:
                    continue
                try:
                    if identity(pid) != expected:
                        continue
                    signal.pidfd_send_signal(handle, signal.SIGKILL if time.monotonic() >= hard else signal.SIGTERM)
                except ProcessLookupError:
                    pass
                finally:
                    os.close(handle)
            time.sleep(.10)
        return False

    # The QA controller supplies fixed token arrays, never a shell. Permit only
    # the single owned product worktree and the pinned detached revisions.
    argv = sys.argv[1:]
    product = os.environ["HUHU_QA_PRODUCT_DIR"]
    store = "--store-dir=" + os.environ["npm_config_store_dir"]
    driver = Path(os.environ["HUHU_QA_E2_DRIVER_DIR"])
    scratch = Path(os.environ["HUHU_QA_SCRATCH_DIR"])
    if driver.parent != scratch or driver.resolve(strict=True) != driver or not driver.is_dir():
        finish("setup-failed", 125, True)
    entry = driver / "run.mjs"
    if entry.resolve(strict=True) != entry or not entry.is_file():
        finish("setup-failed", 125, True)
    stage = os.environ.get("HUHU_QA_STAGE_NAME")
    if stage == "b-confirmed-relative":
        if (os.environ.get("HUHU_QA_CASE_FILE"), os.environ.get("HUHU_QA_CASE_STAGE"), os.environ.get("HUHU_QA_CASE_SHA"),
            os.environ.get("HUHU_QA_VITEST_RECEIPT"), os.environ.get("HUHU_RESTRICTED_PERF", "")) != (
                "packages/kernel/test/search-confirmed-relative.test.ts", stage,
                "51bb708c3c9afba8fa6f08689a234b6fe304677b", str(Path(product).parent / "b-confirmed-relative-vitest-receipt.json"), ""):
            finish("setup-failed", 125, True)
    elif any(os.environ.get(key) for key in ("HUHU_QA_CASE_FILE", "HUHU_QA_CASE_STAGE", "HUHU_QA_CASE_SHA", "HUHU_QA_VITEST_RECEIPT", "HUHU_RESTRICTED_PERF")):
        finish("setup-failed", 125, True)
    safe = permitted(argv, product, entry, store, Path.cwd(), Path(os.environ["GITHUB_WORKSPACE"]).resolve(), stage)
    if not safe:
        finish("setup-failed", 125, True)
    child = subprocess.Popen(argv, stdin=subprocess.DEVNULL)
    reason = None
    try:
        while child.poll() is None:
            if stopping or stop.exists():
                reason = "stop-requested"
                break
            for pid in descendants():
                try:
                    if Path(f"/proc/{pid}/cgroup").read_text() != membership:
                        reason = "cgroup-changed"
                        break
                except FileNotFoundError:
                    pass
            if reason:
                break
            time.sleep(.20)
        if reason is None:
            empty = reap()
            if stopping or stop.exists():
                reason = "stop-requested"
            elif not empty or descendants():
                reason = "live-descendant"
        if reason is None:
            # Reap completed children, then establish zero actual owned
            # descendants. A forced kill is never normalized to child success.
            if not reap() or descendants():
                reason = "late-descendant"
            else:
                finish("child-exit", child.returncode if child.returncode >= 0 else 128 - child.returncode, True)
        if not drain():
            finish("drain-unconfirmed", 125, False)
        finish(reason, 124, True)
    finally:
        # If a status write or another operation threw, ensure the private
        # process tree is still drained before propagating failure.
        if not reap() or descendants():
            if not drain():
                finish("drain-unconfirmed", 125, False)
            finish("late-descendant", 124, True)


if __name__ == "__main__":
    try:
        main()
    except SystemExit:
        raise
    except BaseException:
        print("private Linux supervision failed; no further stages are eligible", file=sys.stderr, flush=True)
        raise SystemExit(125)
