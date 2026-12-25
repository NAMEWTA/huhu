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


def command_spec(stage, scope, product, qa, report_root, store):
    """Exact command/owner table; no dynamic caller argv, shell or arbitrary file."""
    new, old = scope["newProduct"], scope["oldProduct"]
    commands = {
        "create-product": (None, ["git","worktree","add","--detach",product,new]),
        "pnpm-version": (new, ["pnpm","--version"]),
        "pnpm-store": (new, ["pnpm","store","path",store]),
        "frozen-install": (new, ["pnpm","install","--frozen-lockfile",store]),
        "vendor-types": (new, ["pnpm","--workspace-concurrency=1","--filter","./vendor/*","run","build:types"]),
        "parser-controls": (new, ["node",str(qa/".github/scripts/workbench-a23-aggregate-parser-controls.mjs")]),
    }
    commands["homecli-engine"]=(new,["node",str(qa/".github/scripts/workbench-a23-cause-graph.mjs"),product,"homecli-engine",str(qa/".github/scripts/workbench-a23-cause-scope.json"),str(report_root/"homecli-engine.json")])
    for cohort in scope["cohorts"]:
        name=cohort["stage"]
        commands[name]=(new,["pnpm","exec","vitest","run",cohort["file"],*(["--testNamePattern",cohort["testPattern"]] if cohort.get("selectedTitles") else []),"--maxWorkers=1","--minWorkers=1","--reporter=default","--reporter=json","--reporter="+str(qa/".github/scripts/workbench-a23-manifest-runtime-report.mjs"),"--outputFile.json="+str(report_root/(name+".json"))])
    commands["aggregate"]=(new,["pnpm","typecheck"])
    return commands.get(stage)


def main():
    if (os.environ.get("GITHUB_EVENT_NAME"), os.environ.get("GITHUB_REF"), os.environ.get("RUNNER_ENVIRONMENT")) != (
        "push", "refs/heads/qa/workbench-delivery-a23-homecli-d263-aggregate-r2-20261226", "github-hosted"
    ):
        print("unexpected hosted guard context", file=sys.stderr); raise SystemExit(125)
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

    # The QA controller supplies fixed token arrays, never a shell. Permit only
    # the single owned product worktree and the pinned detached revisions.
    argv = sys.argv[1:]
    product = os.environ["HUHU_QA_PRODUCT_DIR"]
    qa = Path(os.environ["GITHUB_WORKSPACE"]).resolve()
    scope_path = qa / ".github/scripts/workbench-a23-cause-scope.json"
    if scope_path.is_symlink() or scope_path.resolve() != scope_path:
        finish("setup-failed", 125,True)
    if hashlib.sha256(scope_path.read_bytes()).hexdigest() != "698536bd782732a3629779bd45ca9643e0c9db80ecac4ad15d291f87c54a4e67":
        finish("setup-failed", 125, True)
    scope = json.loads(scope_path.read_text())
    revision=scope.get("productSource")
    if "ELECTRON_RENDERER_URL" in os.environ:
        finish("setup-failed",125,True)
    if scope.get("status") != "BOUND-REVIEWED" or scope.get("qualificationOnly") is not True or scope.get("qaRef") != os.environ.get("GITHUB_REF") or not isinstance(revision,str) or len(revision)!=40 or any(c not in "0123456789abcdef" for c in revision):
        finish("setup-failed",125,True)
    store = "--store-dir=" + os.environ["npm_config_store_dir"]
    report_root = Path(os.environ["HUHU_QA_REPORT_DIR"])
    run_name = "ac23-" + os.environ["GITHUB_RUN_ID"] + "-" + os.environ["GITHUB_RUN_ATTEMPT"]
    exact_root = Path(os.environ["RUNNER_TEMP"]).resolve() / run_name
    if report_root != exact_root or exact_root.resolve() != exact_root or Path(product) != report_root / "product":
        finish("setup-failed",125,True)
    if (os.environ.get("npm_config_store_dir") != str(exact_root / "pnpm-store") or
        os.environ.get("NODE_OPTIONS") != scope["nodeOptions"] or
        (exact_root / "pnpm-store").resolve() != exact_root / "pnpm-store"):
        finish("setup-failed",125,True)
    scratch = exact_root / "s"
    if (scratch.resolve() != scratch or scratch.is_symlink() or not scratch.is_dir() or
        any(os.environ.get(name) != str(scratch) for name in ("HUHU_QA_SCRATCH_DIR","TMPDIR","TMP","TEMP"))):
        finish("setup-failed",125,True)
    def unused(p):
        return not p.exists() and not p.is_symlink()
    try:
        if stop != report_root / (supervisor_receipt.name.removesuffix("-supervisor.json") + ".stop") or not unused(stop):
            finish("setup-failed", 125, True)
        def git(cwd, *args):
            return subprocess.check_output(["git", *args], cwd=cwd, stdin=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=15).decode().strip()
        qa_head=git(qa,"rev-parse","HEAD")
        if qa_head != os.environ.get("GITHUB_SHA") or git(qa,"show","-s","--format=%P",qa_head)!=revision or git(qa,"show","-s","--format=%T",revision)!=scope["productTree"] or git(qa,"status","--porcelain","--untracked-files=normal"):
            finish("setup-failed",125,True)
        old=scope["oldProduct"]
        if git(qa,"show","-s","--format=%T",old)!=scope["sources"][old]["tree"]:
            finish("setup-failed",125,True)
        diagnostic=qa/".github/scripts/workbench-a23-cause-graph.mjs"
        if diagnostic.resolve()!=diagnostic or diagnostic.is_symlink() or hashlib.sha256(diagnostic.read_bytes()).hexdigest()!=scope["diagnosticSHA256"]:
            finish("setup-failed",125,True)
        records=git(qa,"worktree","list","--porcelain").split("\n\n")
        stage=supervisor_receipt.name.removesuffix("-supervisor.json")
        spec=command_spec(stage, scope, product, qa, report_root, store)
        if spec is None or argv!=spec[1]:
            finish("setup-failed",125,True)
        if stage in tuple(c["stage"] for c in scope["cohorts"]):
            cohort=next(c for c in scope["cohorts"] if c["stage"]==stage)
            reporter=qa/".github/scripts/workbench-a23-manifest-runtime-report.mjs"
            if reporter.resolve()!=reporter or reporter.is_symlink() or hashlib.sha256(reporter.read_bytes()).hexdigest()!=scope["runtimeReporterSHA256"]:
                finish("setup-failed",125,True)
            if any(os.environ.get(k)!=v for k,v in {"HUHU_QA_CASE_FILE":cohort["file"],"HUHU_QA_CASE_STAGE":stage,
                "HUHU_QA_CASE_SHA":revision,"HUHU_QA_VITEST_RECEIPT":str(report_root/(stage+"-vitest-receipt.json"))}.items()):
                finish("setup-failed",125,True)
            if cohort.get("selectedTitles"):
                profile=exact_root/"s"/(stage+"-isolated-profile")
                if any(key in os.environ for key in scope["providerForbiddenEnvironment"]):
                    finish("setup-failed",125,True)
                if profile.resolve()!=profile or profile.is_symlink() or not profile.is_dir():
                    finish("setup-failed",125,True)
                for key,dir in scope["providerProfileNames"].items():
                    target=profile/dir
                    if os.environ.get(key)!=str(target) or target.resolve()!=target or target.is_symlink() or not target.is_dir():
                        finish("setup-failed",125,True)
            if not unused(report_root/(stage+".json")) or not unused(report_root/(stage+"-vitest-receipt.json")):
                finish("setup-failed",125,True)
        expected=spec[0]
        if expected is None:
            if Path.cwd()!=qa or not unused(Path(product)) or len(records)!=1:
                finish("setup-failed",125,True)
        else:
            if Path.cwd()!=Path(product) or Path(product).resolve()!=Path(product) or len(records)!=2 or git(product,"rev-parse","HEAD")!=expected or git(product,"show","-s","--format=%T","HEAD")!=scope["sources"][expected]["tree"] or git(product,"status","--porcelain","--untracked-files=normal") or git(product,"rev-parse","--path-format=absolute","--git-common-dir")!=git(qa,"rev-parse","--path-format=absolute","--git-common-dir"):
                finish("setup-failed",125,True)
            if not any(record.split("\n")[:2]==["worktree "+product,"HEAD "+expected] and "detached" in record.split("\n") for record in records):
                finish("setup-failed",125,True)
        if not unused(supervisor_receipt) or supervisor_receipt.parent!=report_root or supervisor_receipt.name!=stage+"-supervisor.json":
            finish("setup-failed",125,True)
    except (OSError, subprocess.SubprocessError, KeyError, ValueError):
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
