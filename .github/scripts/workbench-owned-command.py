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
        "push", "refs/heads/qa/workbench-delivery-a19-b05-native-linux-r4-20261225", "github-hosted"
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
    run_name = "h9f-" + os.environ["GITHUB_RUN_ID"] + "-" + os.environ["GITHUB_RUN_ATTEMPT"]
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
    safe_runtime=(argv==["dbus-run-session","--","xvfb-run","-a","node",str(runtime_script),"--prepare"] and runtime_script.is_file() and runtime_script.resolve()==runtime_script and os.environ.get("HUHU_QA_RUNTIME_RECEIPT")==str(runtime_receipt) and os.environ.get("HUHU_QA_RUNTIME_SHA")==revision and supervisor_receipt==report_root/"electron-runtime-supervisor.json" and unused(runtime_receipt) and unused(supervisor_receipt))
    ordinary=[
        ("pnpm-version",["pnpm","--version"]),
        ("pnpm-store",["pnpm","store","path",store]),
        ("frozen-install",["pnpm","install","--frozen-lockfile",store]),
        ("vitest-version",["pnpm","exec","vitest","--version"]),
        ("product-build",["pnpm","build"]),
    ]
    safe_ordinary=any(argv==cmd and supervisor_receipt==report_root/(n+"-supervisor.json") and unused(supervisor_receipt) for n,cmd in ordinary)
    safe=create_product or (Path.cwd()==Path(product) and (safe_ordinary or safe_test or safe_browser or safe_node or safe_runtime))
    if not safe or (not safe_runtime and any(os.environ.get(k) is not None for k in ("HUHU_QA_RUNTIME_RECEIPT","HUHU_QA_RUNTIME_SHA"))):
        finish("setup-failed", 125, True)
    child_env = os.environ.copy()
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
