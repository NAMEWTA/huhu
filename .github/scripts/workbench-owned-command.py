"""Dedicated subreaper for the exact Linux hosted QA run; no elevation or global kill."""
import ctypes
import hashlib
import re
import json
import os
import signal
import subprocess
import sys
import time
from pathlib import Path

def main():
    if (os.environ.get("GITHUB_EVENT_NAME"), os.environ.get("GITHUB_REF"), os.environ.get("RUNNER_ENVIRONMENT")) != (
        "push", "refs/heads/qa/workbench-delivery-a04-mail-native-composition-20261226", "github-hosted"
    ):
        print("unexpected hosted guard context", file=sys.stderr); raise SystemExit(125)
    if sys.platform != "linux" or os.environ.get("GITHUB_ACTIONS") != "true" or os.environ.get("RUNNER_OS") != "Linux" or os.environ.get("RUNNER_ARCH") != "X64" or os.environ.get("HUHU_ADMISSION_RUNNER_LABEL") != "ubuntu-22.04" or os.environ.get("GITHUB_REPOSITORY", "").lower() != "namewta/huhu":
        print("unexpected hosted A04 OS/repository", file=sys.stderr); raise SystemExit(125)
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
    scope_path = qa / ".github/scripts/workbench-a04-scope.json"
    if scope_path.is_symlink() or scope_path.resolve() != scope_path or not scope_path.is_file() or hashlib.sha256(scope_path.read_bytes()).hexdigest()!="b57f348e3ed942d66918eafa504bf22c41af66d70dab7e1039f805ac6f40449d":
        finish("setup-failed", 125,True)
    scope = json.loads(scope_path.read_text())
    revision=scope.get("productSource")
    if scope.get("status") != "BOUND-REVIEWED" or scope.get("qualityInventoryReviewed") is not True or not isinstance(revision,str) or len(revision)!=40 or any(c not in "0123456789abcdef" for c in revision):
        finish("setup-failed",125,True)
    store = "--store-dir=" + os.environ["npm_config_store_dir"]
    report_root = Path(os.environ["HUHU_QA_REPORT_DIR"])
    run_name = "a4-" + os.environ["GITHUB_RUN_ID"] + "-" + os.environ["GITHUB_RUN_ATTEMPT"]
    exact_root = Path(os.environ["RUNNER_TEMP"]).resolve() / run_name
    if (report_root != exact_root or exact_root.resolve() != exact_root or Path(product) != report_root / "product"
        or not re.fullmatch(r"[0-9]+",os.environ["GITHUB_RUN_ID"]) or not re.fullmatch(r"[0-9]+",os.environ["GITHUB_RUN_ATTEMPT"])
        or "ELECTRON_RENDERER_URL" in os.environ or revision!="becd74889d982b352d3683c7f5b945daa61f6c99"
        or any(Path(os.environ.get(k,"")) != report_root / v for k,v in
            (("HUHU_QA_PUBLIC_DIR","public"),("HUHU_QA_SCRATCH_DIR","s"),("npm_config_store_dir","pnpm-store"),("TMPDIR","s"),("TMP","s"),("TEMP","s")))
        or not all(p.is_dir() and p.resolve()==p and not p.is_symlink() for p in
                   (qa, report_root, report_root/"public", report_root/"s",report_root/"pnpm-store"))):
        finish("setup-failed",125,True)
    def unused(p):
        return not p.exists() and not p.is_symlink()
    command_stage=os.environ.get("HUHU_QA_COMMAND_STAGE")
    wrapper=str(qa/".github/scripts/workbench-a04-run.mjs")
    def approved_group(stage, args):
        for key, group in scope["groups"].items():
            expected_stage = ("unit-" if group["kind"] == "vitest" else "browser-") + key
            if "linux" not in group["hosts"] or stage != expected_stage:
                continue
            targets = [report_root / (stage + suffix) for suffix in
                       (".json", "-collection.json", "-vitest-receipt.json", "-cases.json", "-supervisor.json")]
            if (args == ["node", wrapper, "--run", key] and
                    supervisor_receipt == report_root / (stage + "-supervisor.json") and
                    os.environ.get("HUHU_QA_CASE_STAGE") == stage and all(unused(p) for p in targets)):
                return True
        return False
    safe_test = approved_group(command_stage, argv)
    create_product=(command_stage=="create-product" and Path.cwd()==qa and argv==["git","worktree","add","--detach",product,revision] and supervisor_receipt==report_root/"create-product-supervisor.json" and unused(Path(product)) and unused(supervisor_receipt))
    ordinary=[
        ("pnpm-version",["pnpm","--version"]),
        ("pnpm-store",["pnpm","store","path",store]),
        ("frozen-install",["pnpm","install","--frozen-lockfile",store]),
        ("vitest-version",["node",wrapper,"--version"]),
        ("product-build",["pnpm","build"]),
        ("web-build",["pnpm","--filter","@huhu/web","run","build"]),
        ("chromium",["node",wrapper,"--chromium"]),
        ("keyring",["node",wrapper,"--keyring"]),
    ]
    ordinary.extend((q["name"],q["args"]) for q in scope["qualityCommands"])
    safe_ordinary=any(command_stage==n and argv==cmd and supervisor_receipt==report_root/(n+"-supervisor.json") and unused(supervisor_receipt) for n,cmd in ordinary)
    safe=(os.environ.get("HUHU_QA_CASE_SHA")==revision and stop==report_root/(str(command_stage)+".stop") and unused(stop) and (create_product or (Path.cwd()==Path(product) and Path(product).is_dir() and Path(product).resolve()==Path(product) and (safe_ordinary or safe_test))))
    if not safe:
        finish("setup-failed", 125, True)
    child_env = os.environ.copy()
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
