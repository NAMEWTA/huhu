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

def command_spec(stage, scope, product, workspace, report, store):
    t,b = scope["testParent"],scope["product"]
    format_paths=scope["formatPaths"]
    cmds={
        "create-product": (None,["git","worktree","add","--detach",product,t]),
        "pnpm-version": (t,["pnpm","--version"]),
        "pnpm-store": (t,["pnpm","store","path",store]),
        "frozen-install": (t,["pnpm","install","--frozen-lockfile",store]),
        "vitest-version": (t,["pnpm","exec","vitest","--version"]),
        "switch-product": (t,["git","switch","--detach",b]),
        "format": (b,["pnpm","exec","oxfmt","--check",*format_paths]),
        "lint": (b,["pnpm","exec","oxlint","-c","oxlint.json",*format_paths]),
        "vendor-types": (b,["pnpm","--workspace-concurrency=1","--filter","./vendor/*","run","build:types"]),
        **{row["key"]:(b,["pnpm","--filter",row["name"],"run","typecheck"]) for row in scope["qualityPackages"]},
    }
    entries=[("old-matched",t,scope["cohorts"][0])]+[("b-"+row["key"],b,row) for row in scope["cohorts"]]
    for name,revision,row in entries:
        cmds[name]=(revision,["pnpm","exec","vitest","run",row["file"],"--maxWorkers=1","--minWorkers=1",
            "--reporter=default","--reporter=json","--reporter="+str(workspace/".github/scripts/workbench-a12-matched-precontrol-report.mjs"),
            "--outputFile.json="+str(report/(name+".json"))])
    return cmds.get(stage)

def main():
    if (os.environ.get("GITHUB_EVENT_NAME"), os.environ.get("GITHUB_REF"), os.environ.get("RUNNER_ENVIRONMENT")) != (
        "push", "refs/heads/qa/workbench-delivery-a12-joint-original-r1-20261226", "github-hosted"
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

    # Exact fixed product worktree, branch, stage, scope, and report destination.
    argv=sys.argv[1:]
    workspace=Path(os.environ["GITHUB_WORKSPACE"]).resolve()
    scope_path=workspace/".github/scripts/workbench-a12-matched-scope.json"
    product=os.environ["HUHU_QA_PRODUCT_DIR"]
    report=Path(os.environ["HUHU_QA_REPORT_DIR"])
    stage=os.environ.get("HUHU_QA_STAGE_NAME")
    expected_report=Path(os.environ["RUNNER_TEMP"]).resolve()/("huhu-a12-matched-precontrol-"+os.environ["GITHUB_RUN_ID"]+"-"+os.environ["GITHUB_RUN_ATTEMPT"])
    def unused(p):return not p.exists() and not p.is_symlink()
    try:
        if scope_path.resolve()!=scope_path or scope_path.is_symlink() or hashlib.sha256(scope_path.read_bytes()).hexdigest()!="24886b9ecbeb9448a2425753a88a86eaeda5689596ff181c85f1f290993530e4":
            finish("setup-failed",125,True)
        scope=json.loads(scope_path.read_text())
        if scope["qaRef"]!=os.environ["GITHUB_REF"] or report!=expected_report or report.resolve()!=report or Path(product)!=report/"product":
            finish("setup-failed",125,True)
        if stop!=report/(stage+".stop") or supervisor_receipt!=report/(stage+"-supervisor.json") or not unused(stop) or not unused(supervisor_receipt):
            finish("setup-failed",125,True)
        scratch=report/"scratch"; store=report/"pnpm-store"
        if scratch.resolve()!=scratch or not scratch.is_dir() or store.resolve()!=store or not store.is_dir() or os.environ.get("npm_config_store_dir")!=str(store) or any(os.environ.get(k)!=str(scratch) for k in ("HUHU_QA_SCRATCH_DIR","TMPDIR","TMP","TEMP")) or os.environ.get("NODE_OPTIONS")!="--max-old-space-size=4096":
            finish("setup-failed",125,True)
        spec=command_spec(stage,scope,product,workspace,report,"--store-dir="+str(store))
        if spec is None or argv!=spec[1]:finish("setup-failed",125,True)
        expected=spec[0]
        def git(cwd,*args):
            return subprocess.check_output(["git",*args],cwd=cwd,stdin=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=15).decode().strip()
        qa=git(workspace,"rev-parse","HEAD")
        if qa!=os.environ["GITHUB_SHA"] or git(workspace,"show","-s","--format=%P",qa)!=scope["product"] or git(workspace,"status","--porcelain","--untracked-files=normal"):
            finish("setup-failed",125,True)
        records=git(workspace,"worktree","list","--porcelain").split("\n\n")
        if expected is None:
            if Path.cwd()!=workspace or len(records)!=1 or not unused(Path(product)):finish("setup-failed",125,True)
        elif Path.cwd()!=Path(product) or Path(product).resolve()!=Path(product) or len(records)!=2 or git(product,"rev-parse","HEAD")!=expected or git(product,"show","-s","--format=%T","HEAD")!=scope["trees"][expected] or git(product,"status","--porcelain","--untracked-files=normal") or git(product,"rev-parse","--path-format=absolute","--git-common-dir")!=git(workspace,"rev-parse","--path-format=absolute","--git-common-dir") or not any(record.split("\n")[:2]==["worktree "+product,"HEAD "+expected] and "detached" in record.split("\n") for record in records):
            finish("setup-failed",125,True)
        test_entries={"old-matched":scope["cohorts"][0],**{"b-"+row["key"]:row for row in scope["cohorts"]}}
        keys=("HUHU_QA_CASE_FILE","HUHU_QA_CASE_STAGE","HUHU_QA_CASE_SHA","HUHU_QA_VITEST_RECEIPT","HUHU_RESTRICTED_PERF")
        if stage in test_entries:
            row=test_entries[stage]
            if tuple(os.environ.get(k,"") for k in keys)!=(row["file"],stage,expected,str(report/(stage+"-vitest-receipt.json")),""):
                finish("setup-failed",125,True)
            if not unused(report/(stage+".json")) or not unused(report/(stage+"-vitest-receipt.json")):
                finish("setup-failed",125,True)
        elif any(os.environ.get(k) for k in keys):finish("setup-failed",125,True)
    except (OSError,subprocess.SubprocessError,KeyError,ValueError,TypeError):
        finish("setup-failed",125,True)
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
