"""Dedicated subreaper for the exact Linux hosted QA run; no elevation or global kill."""
import ctypes
import hashlib
import json
import os
import signal
import subprocess
import sys
import time
from pathlib import Path

def main():
    if (os.environ.get("GITHUB_EVENT_NAME"), os.environ.get("GITHUB_REF"), os.environ.get("RUNNER_ENVIRONMENT")) != (
        "push", "refs/heads/qa/workbench-delivery-a01-e1-owned-worker-r4-2-1-20261225", "github-hosted"
    ):
        print("unexpected hosted guard context", file=sys.stderr); raise SystemExit(125)
    stop = Path(os.environ["HUHU_QA_STOP_FILE"])
    receipt = Path(os.environ["HUHU_QA_SUPERVISOR_FILE"])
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
        temporary = receipt.with_suffix(".tmp")
        handle = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
        with os.fdopen(handle, "w") as stream:
            json.dump(value, stream)
            stream.write("\n")
        try:
            os.link(temporary, receipt, follow_symlinks=False)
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

    # Match every controller stage by its one private report/stop path, cwd and
    # exact argv. No product/driver exists for the initial materialization;
    # afterwards only the verified, canonical derived driver may be used.
    argv = sys.argv[1:]
    env = os.environ
    if (
        (env.get("GITHUB_ACTIONS"), env.get("RUNNER_OS"), env.get("RUNNER_ARCH"),
         env.get("HUHU_ADMISSION_RUNNER_LABEL")) != ("true", "Linux", "X64", "ubuntu-22.04")
        or env.get("GITHUB_REPOSITORY", "").lower() != "namewta/huhu"
        or not env.get("GITHUB_RUN_ID", "").isdigit() or not env.get("GITHUB_RUN_ATTEMPT", "").isdigit()
    ):
        finish("setup-failed", 125, True)
    qa = Path(env["GITHUB_WORKSPACE"]).resolve(strict=True)
    report_root = Path(env["RUNNER_TEMP"]).resolve(strict=True) / (
        "huhu-a01-e1-original-clock-" + env["GITHUB_RUN_ID"] + "-" + env["GITHUB_RUN_ATTEMPT"]
    )
    product_path = report_root / "product"
    root = report_root / "scratch"
    public = report_root / "public"
    store_base = report_root / "pnpm-store"
    new = root / "e1-calibrated"
    if (
        Path(env["HUHU_QA_REPORT_DIR"]) != report_root
        or Path(env["HUHU_QA_PRODUCT_DIR"]) != product_path
        or Path(env["HUHU_QA_SCRATCH_DIR"]) != root
        or Path(env["HUHU_QA_PUBLIC_DIR"]) != public
        or Path(env["npm_config_store_dir"]) != store_base
        or any(not p.is_dir() or p.is_symlink() or p.resolve(strict=True) != p
               for p in (qa, report_root, root, public, store_base))
        or (root / "e1-old").exists() or (root / "e1-old").is_symlink()
    ):
        finish("setup-failed", 125, True)
    product = str(product_path)
    store = "--store-dir=" + str(store_base)
    witness = qa / ".github" / "scripts" / "a01-e1-clock-witness"
    materializer = witness / "materialize-e1-clock.mjs"
    manifest_file = witness / "driver-manifest.json"
    def exact_file(file, digest):
        return (file.is_file() and not file.is_symlink()
                and file.resolve(strict=True) == file
                and hashlib.sha256(file.read_bytes()).hexdigest() == digest)
    if (
        not exact_file(materializer, "a5e2de635a2db6661565e08f4150abf9ccf492378ec12e5c5b568ec46be5e769")
        or not exact_file(manifest_file, "3cba3df191ca270ec98c0dc456fcd8b6dce5def66109310d5b791257889e622e")
    ):
        finish("setup-failed", 125, True)
    manifest = json.loads(manifest_file.read_bytes())
    if (manifest["derivedSha256"], manifest["derivedRuntimeSha256"]) != (
        "6f6264a723e59632396df3110c41cc05833b086fd3d26926c7d4e52b11d88825",
        "c4dd31a352660a2c8cca3d3f3a87718e3eb31d810c0304b847b5903e342dee5a",
    ):
        finish("setup-failed", 125, True)
    stages = {
        "materialize-clock-driver": (qa, ["node", str(materializer), str(qa), str(root)]),
        "create-product": (qa, ["git", "worktree", "add", "--detach", product,
                                 "81ed9dc1d9374d785c8d5ae99cd5cb6b9af5c0e1"]),
        "pnpm-version": (product_path, ["pnpm", "--version"]),
        "pnpm-store": (product_path, ["pnpm", "store", "path", store]),
        "frozen-install": (product_path, ["pnpm", "install", "--frozen-lockfile", store]),
        "instrument-renderer": (product_path, ["node", "--test", "--test-reporter=tap",
                                  "--test-concurrency=1", str(new / "renderer-build.test.mjs")]),
        "instrument-worker": (product_path, ["node", "--test", "--test-reporter=tap",
                                "--test-concurrency=1", str(new / "worker-response.test.mjs")]),
        "instrument-clock": (product_path, ["node", "--test", "--test-reporter=tap",
                               "--test-concurrency=1", str(new / "original-worker-clock.test.mjs")]),
        "instrument-custody": (product_path, ["node", "--test", "--test-reporter=tap",
                                 "--test-concurrency=1", str(new / "scoped-worker-custody.test.mjs")]),
        "legacy-build": (product_path, ["pnpm", "build"]),
        "chromium": (product_path, ["pnpm", "exec", "playwright", "install", "chromium"]),
        "original-clock-web-notes": (product_path, ["node", str(new / "run.mjs"), "--root", product,
          "--mode", "diagnostic", "--suite", "assets", "--host", "web", "--case", "notes", "--runs", "1",
          "--power", "unknown", "--load", "unknown", "--hz", "unknown", "--tier", "L1"]),
    }
    stage = next((name for name in stages if receipt == report_root / (name + "-supervisor.json")), None)
    if (
        stage is None or stop != report_root / (stage + ".stop")
        or receipt.exists() or receipt.is_symlink() or stop.is_symlink()
        or (Path.cwd(), argv) != stages[stage]
    ):
        finish("setup-failed", 125, True)
    if stage in ("materialize-clock-driver", "create-product"):
        if product_path.exists() or product_path.is_symlink():
            finish("setup-failed", 125, True)
    elif not product_path.is_dir() or product_path.is_symlink() or product_path.resolve(strict=True) != product_path:
        finish("setup-failed", 125, True)
    if stage == "materialize-clock-driver":
        if new.exists() or new.is_symlink():
            finish("setup-failed", 125, True)
    else:
        expected = manifest["derivedFiles"]
        if (not new.is_dir() or new.is_symlink() or new.resolve(strict=True) != new
                or sorted(p.name for p in new.iterdir() if p.suffix == ".mjs") != sorted(expected)
                or not all(exact_file(new / name, digest) for name, digest in expected.items())):
            finish("setup-failed", 125, True)
        if stage == "original-clock-web-notes" and ((new / "results").exists() or (new / "results").is_symlink()):
            finish("setup-failed", 125, True)
    child_env=os.environ.copy()
    if argv==["pnpm","build"]: child_env.pop("GITHUB_SHA",None)  # build-info resolves actual detached product HEAD
    child=subprocess.Popen(argv,stdin=subprocess.DEVNULL,env=child_env)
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
