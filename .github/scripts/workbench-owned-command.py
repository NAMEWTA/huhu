"""Dedicated subreaper for the exact Linux hosted QA run; no elevation or global kill."""
import ctypes
import json
import os
import signal
import select
import subprocess
import sys
import time
from pathlib import Path

def wait_runtime_close(reap, descendants, stopped, check_membership, wait_event):
    """This runtime root remains alive until its own adopted child set really ends.

    An event-driven wait is not a cleanup waiver. ECHILD plus no reachable
    descendants is the only successful exit; no forced signal is sent here.
    """
    start = time.monotonic()
    deadline = start + 5.0
    late = False
    def result(state):
        return {"state": state, "lateObserved": late,
                "elapsedMs": round((time.monotonic() - start) * 1000, 3)}
    while True:
        if stopped():
            return "stop-requested", result("interrupted")
        if time.monotonic() >= deadline:
            return "live-descendant", result("timeout")
        empty = reap()
        found = descendants()
        if not check_membership(found):
            return "cgroup-changed", result("membership-changed")
        if stopped():
            return "stop-requested", result("interrupted")
        if time.monotonic() >= deadline:
            return "live-descendant", result("timeout")
        if empty and not found:
            return None, result("naturally-closed")
        late = True
        # Only actual SIGCHLD / stop events can make progress. The short bound
        # also permits an external stop-file check; time alone cannot pass.
        wait_event(min(0.20, max(0.0, deadline - time.monotonic())))


def main():
    if (os.environ.get("GITHUB_EVENT_NAME"), os.environ.get("GITHUB_REF"), os.environ.get("RUNNER_ENVIRONMENT")) != (
        "push", "refs/heads/qa/workbench-delivery-a19-b05-native-linux-r5-20261225", "github-hosted"
    ):
        print("unexpected hosted guard context", file=sys.stderr); raise SystemExit(125)
    stop = Path(os.environ["HUHU_QA_STOP_FILE"])
    outer_receipt = Path(os.environ["HUHU_QA_SUPERVISOR_FILE"])
    runtime_inner = sys.argv[1:] == ["--runtime-close-owner"]
    runtime_owner_receipt = Path(os.environ["HUHU_QA_REPORT_DIR"]) / "electron-runtime-owner.json"
    runtime_owner_vars = ("HUHU_QA_RUNTIME_OWNER_PID", "HUHU_QA_RUNTIME_OWNER_RECEIPT")
    if runtime_inner:
        exact = Path(os.environ["RUNNER_TEMP"]).resolve() / (
            "h9g-" + os.environ["GITHUB_RUN_ID"] + "-" + os.environ["GITHUB_RUN_ATTEMPT"])
        if (exact.resolve() != exact or runtime_owner_receipt.parent != exact or
            outer_receipt != exact / "electron-runtime-supervisor.json" or
            os.environ.get(runtime_owner_vars[0]) != str(os.getppid()) or
            os.environ.get(runtime_owner_vars[1]) != str(runtime_owner_receipt) or
            runtime_owner_receipt.exists() or runtime_owner_receipt.is_symlink()):
            raise SystemExit(125)
    elif any(os.environ.get(k) is not None for k in runtime_owner_vars):
        raise SystemExit(125)
    supervisor_receipt = runtime_owner_receipt if runtime_inner else outer_receipt
    runtime_close = {"state": "not-started", "lateObserved": False, "elapsedMs": 0}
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
        if runtime_inner:
            value["runtimeClose"] = runtime_close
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
    parent = int(os.environ[runtime_owner_vars[0] if runtime_inner else "HUHU_QA_SUPERVISOR_PARENT_PID"])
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
    qa = Path(os.environ["GITHUB_WORKSPACE"]).resolve()
    scope_path = qa / ".github/scripts/workbench-joint-scope.json"
    if scope_path.is_symlink() or scope_path.resolve() != scope_path:
        finish("setup-failed", 125,True)
    scope = json.loads(scope_path.read_text())
    revision=scope.get("productSource")
    if scope.get("status") != "BOUND-REVIEWED" or scope.get("a19InventoryReviewed") is not True or scope.get("a19B05InventoryReviewed") is not True or not isinstance(revision,str) or len(revision)!=40 or any(c not in "0123456789abcdef" for c in revision):
        finish("setup-failed",125,True)
    store = "--store-dir=" + os.environ["npm_config_store_dir"]
    report_root = Path(os.environ["HUHU_QA_REPORT_DIR"])
    run_name = "h9g-" + os.environ["GITHUB_RUN_ID"] + "-" + os.environ["GITHUB_RUN_ATTEMPT"]
    exact_root = Path(os.environ["RUNNER_TEMP"]).resolve() / run_name
    if report_root != exact_root or exact_root.resolve() != exact_root or Path(product) != report_root / "product":
        finish("setup-failed",125,True)
    scratch=report_root/"s"
    if scratch.resolve()!=scratch or not scratch.is_dir() or any(os.environ.get(k)!=str(scratch) for k in ["HUHU_QA_SCRATCH_DIR","TMPDIR","TMP","TEMP"]):
        finish("setup-failed",125,True)
    cache=report_root/"electron-cache"
    home=report_root/"electron-home"
    if any(p.resolve()!=p or not p.is_dir() for p in (cache,home)) or os.environ.get("electron_config_cache")!=str(cache) or os.environ.get("HUHU_QA_ELECTRON_HOME")!=str(home):
        finish("setup-failed",125,True)
    def unused(p):
        return not p.exists() and not p.is_symlink()
    def escape_title(value):
        return "".join(("\\"+v if v in ".*+?^${}()|[]\\" else v) for v in value)
    def selected_pattern(c):
        return "--testNamePattern=(?:^|[ >])(?:"+"|".join(escape_title(t) for t in c["titles"])+")$"
    reporter = "--reporter=" + str(qa / ".github/scripts/workbench-scoped-ordinary-report.mjs")
    safe_test = False
    for c in scope["cohorts"]:
        stage="unit-"+c["key"]; out=report_root/(stage+".json"); receipt=report_root/(stage+"-vitest-receipt.json")
        form=["pnpm","exec","vitest","run",c["file"],"--maxWorkers=1","--minWorkers=1","--reporter=default","--reporter=json",reporter,"--outputFile.json="+str(out)]
        if c["mode"]=="selected":form.append(selected_pattern(c))
        if argv==form and os.environ.get("HUHU_QA_CASE_STAGE")==stage and os.environ.get("HUHU_QA_CASE_FILE")==c["file"] and os.environ.get("HUHU_QA_CASE_SHA")==revision and os.environ.get("HUHU_QA_VITEST_RECEIPT")==str(receipt) and supervisor_receipt==report_root/(stage+"-supervisor.json") and all(unused(p) for p in (out,receipt,supervisor_receipt)):
            safe_test=True
    safe_browser=False
    for w in scope["witnesses"]:
        stage="browser-"+w["key"];out=report_root/(stage+".json")
        phase_ok=os.environ.get("HUHU_QA_B15_PHASE_RECEIPT") is None
        argv0=["dbus-run-session","--","xvfb-run","-a","pnpm","e2e","tests/e2e/"+w["file"]+":"+str(w["line"]),"--workers=1","--reporter=list,json"]
        if "modeTitle" in w:
            if not (w["file"]=="knowledge/note-timeline.spec.ts" and w["modeTitle"] in ["实时预览","源码","阅读"] and w["titles"]==["文档详情原位比较草稿与提交 · "+w["modeTitle"]]):finish("setup-failed",125,True)
            argv0 += ["--grep", escape_title(w["titles"][0])+"$"]
        if phase_ok and argv==argv0 and os.environ.get("PLAYWRIGHT_JSON_OUTPUT_FILE")==str(out) and supervisor_receipt==report_root/(stage+"-supervisor.json") and unused(out) and unused(supervisor_receipt):
            safe_browser=True
    safe_node=any(argv==["node","--test","--test-concurrency=1","--test-reporter=tap",c["file"]] and supervisor_receipt==report_root/("node-"+c["key"]+"-supervisor.json") and unused(supervisor_receipt) for c in scope["nodeCohorts"])
    create_product=(Path.cwd()==qa and argv==["git","worktree","add","--detach",product,revision] and supervisor_receipt==report_root/"create-product-supervisor.json" and unused(Path(product)) and unused(supervisor_receipt))
    runtime_receipt=report_root/"electron-runtime.json"
    runtime_script=qa/".github/scripts/workbench-electron-runtime.mjs"
    runtime_owner_script = qa / ".github/scripts/workbench-owned-command.py"
    runtime_wrapper = ["dbus-run-session","--","xvfb-run","-a","node",str(runtime_script),"--prepare"]
    runtime_root = ["python3",str(runtime_owner_script),"--runtime-close-owner"]
    runtime_receipt_owner = report_root / "electron-runtime-owner.json"
    runtime_form = (["--runtime-close-owner"] if runtime_inner else runtime_root)
    safe_runtime=(argv==runtime_form and runtime_owner_script.is_file() and runtime_owner_script.resolve()==runtime_owner_script and runtime_script.is_file() and runtime_script.resolve()==runtime_script and os.environ.get("HUHU_QA_RUNTIME_RECEIPT")==str(runtime_receipt) and os.environ.get("HUHU_QA_RUNTIME_SHA")==revision and outer_receipt==report_root/"electron-runtime-supervisor.json" and supervisor_receipt==(runtime_receipt_owner if runtime_inner else outer_receipt) and unused(runtime_receipt) and unused(outer_receipt) and unused(runtime_receipt_owner))
    ordinary=[
        ("pnpm-version",["pnpm","--version"]),
        ("pnpm-store",["pnpm","store","path",store]),
        ("frozen-install",["pnpm","install","--frozen-lockfile",store]),
        ("vitest-version",["pnpm","exec","vitest","--version"]),
        ("product-build",["pnpm","build"]),
    ]
    safe_ordinary=any(argv==cmd and supervisor_receipt==report_root/(n+"-supervisor.json") and unused(supervisor_receipt) for n,cmd in ordinary)
    safe=create_product or (Path.cwd()==Path(product) and (safe_ordinary or safe_test or safe_browser or safe_node or safe_runtime))
    if not safe or (runtime_inner and not safe_runtime) or (not safe_runtime and any(os.environ.get(k) is not None for k in ("HUHU_QA_RUNTIME_RECEIPT","HUHU_QA_RUNTIME_SHA"))):
        finish("setup-failed", 125, True)
    child_env = os.environ.copy()
    if safe_runtime and not runtime_inner:
        child_env[runtime_owner_vars[0]] = str(own)
        child_env[runtime_owner_vars[1]] = str(runtime_receipt_owner)
    if runtime_inner:
        # The pinned wrapper is the only nested entry. Do not give the runtime
        # installer/version subcommands a reusable inner-owner admission token.
        argv = runtime_wrapper
        for key in runtime_owner_vars:
            child_env.pop(key, None)
        read_signal, write_signal = os.pipe2(os.O_NONBLOCK | os.O_CLOEXEC)
        previous_wakeup = signal.set_wakeup_fd(write_signal)
        previous_chld = signal.signal(signal.SIGCHLD, lambda *_: None)
        def wait_event(timeout):
            if select.select([read_signal], [], [], timeout)[0]:
                while True:
                    try:
                        if not os.read(read_signal, 4096):
                            break
                    except BlockingIOError:
                        break
        def member(found):
            for pid, expected in found.items():
                try:
                    if identity(pid) == expected and Path(f"/proc/{pid}/cgroup").read_text() != membership:
                        return False
                except FileNotFoundError:
                    pass
            return True
    if argv in (["pnpm", "build"],["pnpm","--filter","@huhu/web","run","build"]):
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
        if reason is None and runtime_inner:
            reason, runtime_close = wait_runtime_close(reap, descendants,
                lambda: stopping or stop.exists(), member, wait_event)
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
        try:
            if not reap() or descendants():
                if not drain():
                    finish("drain-unconfirmed", 125, False)
                finish("late-descendant", 124, True)
        finally:
            if runtime_inner:
                signal.set_wakeup_fd(previous_wakeup)
                signal.signal(signal.SIGCHLD, previous_chld)
                os.close(read_signal)
                os.close(write_signal)


if __name__ == "__main__":
    try:
        main()
    except SystemExit:
        raise
    except BaseException:
        print("private Linux supervision failed; no further stages are eligible", file=sys.stderr, flush=True)
        raise SystemExit(125)
