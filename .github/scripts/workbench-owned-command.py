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

REF='refs/heads/qa/workbench-delivery-a04-source-qualification-r2-20261226'
PRODUCT='417217ea36957391298168091a2be37808740374'
SCOPE='29056bb9745002ad63f3915f6a04325429c3bbe1dc0456c4ee37d4e2f9cdc2bc'
def command_allowed(argv,env,cwd):
    try:
        if (env["GITHUB_ACTIONS"],env["GITHUB_EVENT_NAME"],env["GITHUB_REF"],env["RUNNER_ENVIRONMENT"],env["RUNNER_OS"],env["RUNNER_ARCH"],env["HUHU_ADMISSION_RUNNER_LABEL"])!=("true","push",REF,"github-hosted","Linux","X64","ubuntu-22.04") or env["GITHUB_REPOSITORY"].lower()!="namewta/huhu" or not re.fullmatch(r"[0-9]+",env["GITHUB_RUN_ID"]) or not re.fullmatch(r"[0-9]+",env["GITHUB_RUN_ATTEMPT"]):return False
        qa=Path(env["GITHUB_WORKSPACE"]).resolve()
        own=Path(env["RUNNER_TEMP"]).resolve()/("a4-"+env["GITHUB_RUN_ID"]+"-"+env["GITHUB_RUN_ATTEMPT"])
        product=own/"product";scratch=own/"s";public=own/"public";store=own/"pnpm-store"
        if not all(p.is_dir() and p.resolve()==p and not p.is_symlink() for p in (qa,own,scratch,public,store)):return False
        if any(Path(env[k])!=v for k,v in (("HUHU_QA_REPORT_DIR",own),("HUHU_QA_PRODUCT_DIR",product),("HUHU_QA_SCRATCH_DIR",scratch),("HUHU_QA_PUBLIC_DIR",public),("npm_config_store_dir",store),("TMPDIR",scratch),("TMP",scratch),("TEMP",scratch))) or "ELECTRON_RENDERER_URL" in env:return False
        f=qa/".github/scripts/workbench-a04-scope.json"
        if not f.is_file() or f.is_symlink() or f.resolve()!=f or hashlib.sha256(f.read_bytes()).hexdigest()!=SCOPE:return False
        scope=json.loads(f.read_bytes());b=PRODUCT
        if scope["status"]!="BOUND-REVIEWED" or scope["sourceOnly"] is not True or scope["qualityInventoryReviewed"] is not True or scope["productSource"]!=b or env["HUHU_QA_CASE_SHA"]!=b:return False
        wrapper=qa/".github/scripts/workbench-a04-run.mjs";control=qa/scope["controlFile"]["file"]
        for p,sha in ((wrapper,scope["wrapperSha256"]),(control,scope["controlFile"]["sha256"])):
            if not p.is_file() or p.is_symlink() or p.resolve()!=p or hashlib.sha256(p.read_bytes()).hexdigest()!=sha:return False
        name=env["HUHU_QA_COMMAND_STAGE"]
        plan={q["name"]:(qa,q["args"],None) for q in scope["phaseOne"]}
        plan.update({"create-product":(qa,["git","worktree","add","--detach",str(product),b],None),
            "pnpm-version":(product,["pnpm","--version"],None),
            "pnpm-store":(product,["pnpm","store","path","--store-dir="+str(store)],None),
            "frozen-install":(product,["pnpm","install","--frozen-lockfile","--store-dir="+str(store)],None),
            "vitest-version":(product,["node",str(wrapper),"--version"],None),
            "format-proposals":(product,["node",str(wrapper),"--format-proposals"],None)})
        for q in scope["qualityCommands"]:plan[q["name"]]=(product,q["args"],None)
        for key,g in scope["groups"].items():
            if g["kind"]=="vitest" and "linux" in g["hosts"]:plan["unit-"+key]=(product,["node",str(wrapper),"--run",key],g)
        expected_cwd,args,group=plan[name]
        if Path(cwd)!=expected_cwd or argv!=args:return False
        if (expected_cwd==qa and (product.exists() or product.is_symlink())) or (expected_cwd==product and (not product.is_dir() or product.is_symlink() or product.resolve()!=product)):return False
        stop=own/(name+".stop");supervisor=own/(name+"-supervisor.json")
        if Path(env["HUHU_QA_STOP_FILE"])!=stop or Path(env["HUHU_QA_SUPERVISOR_FILE"])!=supervisor or any(p.exists() or p.is_symlink() for p in (stop,supervisor)):return False
        if group:
            if env["HUHU_QA_CASE_STAGE"]!=name:return False
            targets=[own/(name+x) for x in (".json","-collection.json","-vitest-receipt.json","-cases.json")]
            if any(p.exists() or p.is_symlink() for p in targets):return False
            for p in group["files"]:
                f=product/p
                if not f.is_file() or f.is_symlink() or f.resolve()!=f:return False
                data=f.read_bytes()
                if hashlib.sha1(b"blob "+str(len(data)).encode()+b"\0"+data).hexdigest()!=scope["sourceBlobs"][p]:return False
        elif "HUHU_QA_CASE_STAGE" in env:return False
        if name=="format-proposals" and ((public/"format-proposals").exists() or (public/"format-proposals").is_symlink()):return False
        return True
    except (KeyError,OSError,ValueError,TypeError,RuntimeError):return False

def main():
    if (os.environ.get("GITHUB_EVENT_NAME"), os.environ.get("GITHUB_REF"), os.environ.get("RUNNER_ENVIRONMENT")) != (
        "push", REF, "github-hosted"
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

    # Same owned supervisor and stop protocol; only the exact source-only
    # command vector is admitted, without browser/build or native group.
    argv=sys.argv[1:]
    if not command_allowed(argv,os.environ,Path.cwd()):
        finish("setup-failed",125,True)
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
