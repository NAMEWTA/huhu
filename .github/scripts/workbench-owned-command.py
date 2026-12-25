"""Dedicated subreaper for the exact Linux hosted QA run; no elevation or global kill."""
import ctypes
import re
import hashlib
import json
import os
import signal
import subprocess
import sys
import time
from pathlib import Path

SURVIVOR_KINDS = ("xvfb", "dbus", "electron", "chromium", "crashpad", "node", "pnpm", "shell", "core", "python", "other", "unavailable")
SURVIVOR_STATES = ("running", "sleeping", "uninterruptible", "stopped", "zombie", "dead", "other", "unavailable")

def survivor_census(found, read_metadata):
    """Bounded count-only census of already proven descendants; no PID/name/argv is exported."""
    kind_counts = dict.fromkeys(SURVIVOR_KINDS, 0)
    state_counts = dict.fromkeys(SURVIVOR_STATES, 0)
    limit = 256
    for pid, expected in list(found.items())[:limit]:
        data = read_metadata(pid, expected)
        if data is None:
            kind = state = "unavailable"
        else:
            name, code = data
            kind = {
                "Xvfb": "xvfb", "dbus-daemon": "dbus", "dbus-broker": "dbus",
                "electron": "electron", "Electron": "electron", "chrome": "chromium",
                "chromium": "chromium", "chromium-browse": "chromium", "chrome_crashpad": "crashpad",
                "node": "node", "pnpm": "pnpm", "sh": "shell", "dash": "shell", "bash": "shell",
                "hc": "core", "huhu": "core", "herdr": "core", "python3": "python", "python": "python",
            }.get(name, "other")
            state = {
                "R": "running", "S": "sleeping", "I": "sleeping", "D": "uninterruptible",
                "T": "stopped", "t": "stopped", "Z": "zombie", "X": "dead", "x": "dead",
            }.get(code, "other")
        kind_counts[kind] += 1
        state_counts[state] += 1
    return {"observedCount": len(found), "classifiedCount": min(limit, len(found)),
            "capped": len(found) > limit, "byKind": kind_counts, "byState": state_counts}


REF='refs/heads/qa/workbench-delivery-a23-workspace-tail-583-20261226'
PRODUCT='d2634ce68af82dfa3ba9e640b6660fa18bc3e333'
SCOPE='447356800cd2ecf3175c9d2590bd7652fe465adf755cdfa1d6e1ac51483ac951'
def command_allowed(argv,env,cwd):
    try:
        if (env["GITHUB_ACTIONS"],env["GITHUB_EVENT_NAME"],env["GITHUB_REF"],env["RUNNER_ENVIRONMENT"],env["RUNNER_OS"],env["RUNNER_ARCH"],env["HUHU_ADMISSION_RUNNER_LABEL"])!=("true","push",REF,"github-hosted","Linux","X64","ubuntu-22.04") or env["GITHUB_REPOSITORY"].lower()!="namewta/huhu" or not re.fullmatch(r"[0-9]+",env["GITHUB_RUN_ID"]) or not re.fullmatch(r"[0-9]+",env["GITHUB_RUN_ATTEMPT"]):return False
        qa=Path(env["GITHUB_WORKSPACE"]).resolve();root=Path(env["RUNNER_TEMP"]).resolve()/("w6-"+env["GITHUB_RUN_ID"]+"-"+env["GITHUB_RUN_ATTEMPT"])
        product=root/"product";scratch=root/"s";store=root/"pnpm-store";public=root/"public"
        if not all(p.is_dir() and p.resolve()==p and not p.is_symlink() for p in (qa,root,scratch,store,public,root/"home")):return False
        if any(Path(env[k])!=p for k,p in (("HUHU_QA_REPORT_DIR",root),("HUHU_QA_PRODUCT_DIR",product),("HUHU_QA_SCRATCH_DIR",scratch),("HUHU_QA_PUBLIC_DIR",public),("npm_config_store_dir",store),("TMPDIR",scratch),("TMP",scratch),("TEMP",scratch))) or "ELECTRON_RENDERER_URL" in env:return False
        p=qa/".github/scripts/workbench-workspace-scope.json"
        if not p.is_file() or p.is_symlink() or p.resolve()!=p or hashlib.sha256(p.read_bytes()).hexdigest()!=SCOPE:return False
        scope=json.loads(p.read_bytes());b=PRODUCT
        if scope["status"]!="BOUND-DIAGNOSTIC-STATIC" or scope["productSource"]!=b:return False
        script=qa/scope["runnerFile"]["file"]
        if not script.is_file() or script.is_symlink() or script.resolve()!=script or hashlib.sha256(script.read_bytes()).hexdigest()!=scope["runnerFile"]["sha256"]:return False
        plan={q["name"]:("","",qa,q["args"]) for q in scope["phases"]}
        plan.update({
          "reporter-controls":("","",qa,["node",str(script),"--controls"]),
          "create-product":("",b,qa,["git","worktree","add","--detach",str(product),b]),
          "pnpm-version":(b,b,product,["pnpm","--version"]),
          "pnpm-store":(b,b,product,["pnpm","store","path","--store-dir="+str(store)]),
          "frozen-install":(b,b,product,["pnpm","install","--frozen-lockfile","--store-dir="+str(store)]),
          "vendor-types":(b,b,product,["pnpm","--workspace-concurrency=1","--filter","./vendor/*","run","build:types"]),
          "workspace-tail":(b,b,product,["node",str(script),"--diagnose"])})
        name=env["HUHU_QA_STAGE"];before,after,expected,args=plan[name]
        if (env["HUHU_QA_STAGE_BEFORE"],env["HUHU_QA_STAGE_AFTER"],Path(cwd),argv)!=(before,after,expected,args):return False
        if (not before and (product.exists() or product.is_symlink())) or (before and (not product.is_dir() or product.is_symlink() or product.resolve()!=product)):return False
        if before:
            for f,v in scope["fixedInputs"].items():
                p=product/f
                if not p.is_file() or p.is_symlink() or p.resolve()!=p or hashlib.sha256(p.read_bytes()).hexdigest()!=v["sha256"]:return False
        stop=root/(name+".stop");supervisor=root/(name+"-supervisor.json")
        if Path(env["HUHU_QA_STOP_FILE"])!=stop or Path(env["HUHU_QA_SUPERVISOR_FILE"])!=supervisor or any(p.exists() or p.is_symlink() for p in (stop,supervisor)):return False
        if name=="reporter-controls" and any(p.exists() or p.is_symlink() for p in (root/"reporter-control.json",public/"reporter-controls.json")):return False
        if name in ("create-product","pnpm-version","pnpm-store","frozen-install","vendor-types","workspace-tail"):
            marker=root/"reporter-control.json"
            if not marker.is_file() or marker.is_symlink() or marker.resolve()!=marker:return False
            proof=json.loads(marker.read_bytes())
            if proof["source"]!=b or proof["pnpm"]!="12.10.1" or proof["selected"] not in ("ndjson","append-only") or proof["pureControls"]!=scope["expectedPureControls"] or len([p for p in proof["attempts"] if p["qualified"] and p["mode"]==proof["selected"]])!=1:return False
            if name=="workspace-tail" and any(p.exists() or p.is_symlink() for p in (root/"workspace-tail.raw",root/"workspace-tail.other",public/"workspace-tail-attribution.json")):return False
        return True
    except (KeyError,OSError,ValueError,TypeError,RuntimeError):return False

def main():
    if (os.environ.get("GITHUB_EVENT_NAME"), os.environ.get("GITHUB_REF"), os.environ.get("RUNNER_ENVIRONMENT")) != (
        "push", REF, "github-hosted"
    ):
        print("unexpected hosted guard context", file=sys.stderr); raise SystemExit(125)
    argv=sys.argv[1:]
    if not command_allowed(argv,os.environ,Path.cwd()):
        print("exact owned stage rejected",file=sys.stderr,flush=True)
        raise SystemExit(125)
    stop = Path(os.environ["HUHU_QA_STOP_FILE"])
    supervisor_receipt = Path(os.environ["HUHU_QA_SUPERVISOR_FILE"])
    own = os.getpid()
    reaped = 0
    child = None
    survivors = None

    def finish(outcome, code, drained):
        # No raw subprocess output, argv, data, cgroup paths, credentials or PIDs.
        value = {
            "protocol": 1,
            "outcome": outcome,
            "exitCode": code,
            "rootExitCode": child.returncode if child is not None else None,
            "reaped": reaped,
            "drained": drained,
            "survivors": survivors,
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

    def read_survivor_metadata(pid, expected):
        # This metadata is read only for the already verified owned tree, and
        # revalidated by PID start identity; an exit/reparent/race is unknown.
        try:
            if identity(pid) != expected:
                return None
            fields = Path(f"/proc/{pid}/stat").read_text().rsplit(")", 1)[1].split()
            name = Path(f"/proc/{pid}/comm").read_text(errors="replace").strip()
            if (int(fields[1]), int(fields[19])) != expected or identity(pid) != expected:
                return None
            return name, fields[0]
        except (OSError, ValueError, IndexError):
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

    # Exact command admission is completed before ownership setup.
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
            else:
                found = descendants()
                if not empty or found:
                    reason = "live-descendant"
                    survivors = survivor_census(found, read_survivor_metadata)
        if reason is None:
            # Reap completed children, then establish zero actual owned
            # descendants. A forced kill is never normalized to child success.
            empty = reap()
            found = descendants()
            if not empty or found:
                reason = "late-descendant"
                survivors = survivor_census(found, read_survivor_metadata)
            else:
                finish("child-exit", child.returncode if child.returncode >= 0 else 128 - child.returncode, True)
        if not drain():
            finish("drain-unconfirmed", 125, False)
        finish(reason, 124, True)
    finally:
        # If a status write or another operation threw, ensure the private
        # process tree is still drained before propagating failure.
        empty = reap()
        found = descendants()
        if not empty or found:
            if survivors is None:
                survivors = survivor_census(found, read_survivor_metadata)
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
