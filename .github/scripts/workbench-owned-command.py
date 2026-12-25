"""Dedicated subreaper for the exact Linux hosted QA run; no elevation or global kill."""
import ctypes
import json
import os
import signal
import subprocess
import sys
import time
from pathlib import Path

def main():
    if (os.environ.get("GITHUB_EVENT_NAME"), os.environ.get("GITHUB_REF"), os.environ.get("RUNNER_ENVIRONMENT")) != (
        "push", "refs/heads/qa/workbench-delivery-a12-search-path-qualification-20261225", "github-hosted"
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
    revisions = {"dc42f6dd0c0cbe7c65aed8ffeb7cb34d9757490f", "f7d9fd95a88d07b29976e79dd7fbd06c1000259e"}
    store = "--store-dir=" + os.environ["npm_config_store_dir"]
    expected_files = {
        "packages/kernel/test/search-restricted-stages.test.ts",
        "packages/kernel/test/search-restricted.test.ts",
        "packages/kernel/test/search-path-syntax.test.ts",
        "packages/vault/test/search-restricted.test.ts",
        "packages/vault/test/search-source-key.test.ts",
        "packages/kernel/test/search-scope-values.test.ts",
        "packages/kernel/test/search-path-syntax-parent.test.ts",
        "packages/kernel/test/search-path-policy-parity.test.ts",
        "packages/kernel/test/search-restricted-perf.test.ts",
    }
    driver = Path(os.environ["HUHU_QA_E2_DRIVER_DIR"])
    scratch = Path(os.environ["HUHU_QA_SCRATCH_DIR"])
    if driver.parent != scratch or driver.resolve(strict=True) != driver or not driver.is_dir():
        finish("setup-failed", 125, True)
    entry = driver / "run.mjs"
    if entry.resolve(strict=True) != entry or not entry.is_file():
        finish("setup-failed", 125, True)
    e2_commands = [
        ["node", str(entry), "--root", product, "--phase", "dispatcher",
         "--label", label, "--power", "unknown", "--idle", "shared",
         "--timeout-sec", "600", "--resource-budget", "10,3,40,10"]
        for label in ("a12a", "a12b")
    ]
    safe_test = False
    reporter = "--reporter=" + str(Path(os.environ["GITHUB_WORKSPACE"]).resolve() /
                                   ".github/scripts/workbench-a12-report.mjs")
    if (
        len(argv) == 11 and argv[:4] == ["pnpm", "exec", "vitest", "run"] and argv[4] in expected_files
        and argv[5:10] == ["--maxWorkers=1", "--minWorkers=1", "--reporter=default", "--reporter=json", reporter]
        and argv[10].startswith("--outputFile.json=")
    ):
        output = Path(argv[10].split("=", 1)[1])
        vitest_receipt = Path(os.environ["HUHU_QA_VITEST_RECEIPT"])
        report_dir = Path(os.environ["HUHU_QA_REPORT_DIR"])
        stage = os.environ["HUHU_QA_CASE_STAGE"]
        safe_test = (
            output == report_dir / (stage + ".json")
            and vitest_receipt == report_dir / (stage + "-vitest-receipt.json")
            and supervisor_receipt == report_dir / (stage + "-supervisor.json")
            and len({output, vitest_receipt, supervisor_receipt}) == 3
            and not supervisor_receipt.exists() and not supervisor_receipt.is_symlink()
            and os.environ["HUHU_QA_CASE_FILE"] == argv[4]
            and os.environ["HUHU_QA_CASE_SHA"] in revisions
            and os.environ.get("HUHU_RESTRICTED_PERF", "") == ("stages" if argv[4] == "packages/kernel/test/search-restricted-perf.test.ts" else "")
            and not output.exists() and not output.is_symlink()
            and not vitest_receipt.exists() and not vitest_receipt.is_symlink()
        )
    safe = (
        (argv == ["git", "worktree", "add", "--detach", product, "f7d9fd95a88d07b29976e79dd7fbd06c1000259e"]
         and Path.cwd() == Path(os.environ["GITHUB_WORKSPACE"]).resolve())
        or (len(argv) == 4 and argv[:3] == ["git", "switch", "--detach"] and argv[3] in revisions
            and Path.cwd() == Path(product))
        or (Path.cwd() == Path(product) and (
            argv in (["pnpm", "--version"], ["pnpm", "store", "path", store],
                     ["pnpm", "install", "--frozen-lockfile", store],
                     ["pnpm", "exec", "vitest", "--version"]) or argv in e2_commands or safe_test
        ))
    )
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
