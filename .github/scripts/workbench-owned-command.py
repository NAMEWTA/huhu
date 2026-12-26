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
        "push", "refs/heads/qa/workbench-delivery-a15-font-pair-native-20261225", "github-hosted"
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
    revisions = {"5a0b0553174256b9e4ad5cc14651055f167f0091"}
    store = "--store-dir=" + os.environ["npm_config_store_dir"]
    expected_files = {
        "packages/ui/test/theme.test.ts", "packages/workbench/test/appearance-density.test.tsx", "plugins/homecli/test/terminal-font.test.ts",
    }
    safe_test = False
    reporter = "--reporter=" + str(Path(os.environ["GITHUB_WORKSPACE"]).resolve() /
                                   ".github/scripts/workbench-a15-report.mjs")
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
            and not output.exists() and not output.is_symlink()
            and not vitest_receipt.exists() and not vitest_receipt.is_symlink()
        )
    specs = {
        "mono-glyph": "tests/e2e/workflows/a15-mono-glyphs.spec.ts:208",
        "mono-ssh": "tests/e2e/workflows/a15-mono-glyphs.spec.ts:292",
        "controls": "tests/e2e/workflows/a15-theme-controls.spec.ts:7",
        "host-layout": "tests/e2e/workflows/t3-ui-02-appearance.spec.ts:153",
        "host-materials": "tests/e2e/workflows/t3-ui-02-appearance.spec.ts:382",
    }
    safe_browser = False
    for key, spec in specs.items():
        form = (["dbus-run-session", "--", "xvfb-run", "-a"] if key != "controls" else []) + ["pnpm","e2e",spec,"--workers=1","--reporter=list,json"]
        root = Path(os.environ["HUHU_QA_REPORT_DIR"])
        stages = ["browser-" + key] + (["old-browser-" + key] if key in ("mono-glyph","mono-ssh") else [])
        for stage in stages:
            output = root / (stage + ".json")
            if argv == form and os.environ.get("PLAYWRIGHT_JSON_OUTPUT_FILE") == str(output) and not output.exists() and not output.is_symlink() and supervisor_receipt == root / (stage + "-supervisor.json"):
                safe_browser = True
    qa = Path(os.environ["GITHUB_WORKSPACE"]).resolve()
    report_root = Path(os.environ["HUHU_QA_REPORT_DIR"])
    palette_out = report_root / "palette-private.json"
    palette_driver = qa / ".github/scripts/workbench-a15-disabled-palette.mjs"
    safe_palette = (argv == ["node",str(palette_driver),"--diagnose",str(palette_out)] and
                    supervisor_receipt == report_root / "real-palette-matrix-supervisor.json" and
                    not palette_out.exists() and not palette_out.is_symlink() and palette_driver.resolve() == palette_driver and palette_driver.is_file())
    old = "f37df94efadb6704eeeb29db055f42db9f60b3e2"
    run_name = "huhu-a15-mono-pair-" + os.environ["GITHUB_RUN_ID"] + "-" + os.environ["GITHUB_RUN_ATTEMPT"]
    exact_root = Path(os.environ["RUNNER_TEMP"]).resolve() / run_name
    if report_root != exact_root or exact_root.resolve() != exact_root or Path(product) != report_root / "product":
        finish("setup-failed", 125, True)
    create_old = (Path.cwd() == qa and argv == ["git","worktree","add","--detach",product,old] and
                  supervisor_receipt == report_root / "create-old-supervisor.json" and not Path(product).exists())
    retire_old = (Path.cwd() == qa and argv == ["git","worktree","remove","--force",product] and
                  supervisor_receipt == report_root / "retire-old-supervisor.json" and Path(product).resolve() == Path(product) and
                  subprocess.check_output(["git","-C",product,"rev-parse","HEAD"],text=True).strip() == old and
                  subprocess.run(["git","-C",product,"symbolic-ref","--quiet","HEAD"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).returncode == 1)
    safe = (create_old or retire_old or
        (argv == ["git", "worktree", "add", "--detach", product, "5a0b0553174256b9e4ad5cc14651055f167f0091"] and Path.cwd() == Path(os.environ["GITHUB_WORKSPACE"]).resolve())
        or (Path.cwd() == Path(product) and (
            argv in (["pnpm","--version"],["pnpm","store","path",store],["pnpm","install","--frozen-lockfile",store],["pnpm","exec","vitest","--version"],["pnpm","gen:themes"],["pnpm","build"],["pnpm","exec","playwright","install","chromium"])
            or safe_test or safe_browser or safe_palette
        ))
    )
    if not safe:
        finish("setup-failed", 125, True)
    child_env = os.environ.copy()
    if argv == ["pnpm", "build"]:
        # Source-owned build-info normally prefers the workflow SHA. Let it independently
        # resolve git HEAD in the already-verified detached product checkout instead.
        child_env.pop("GITHUB_SHA", None)
    child = subprocess.Popen(argv, stdin=subprocess.DEVNULL, env=child_env)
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
