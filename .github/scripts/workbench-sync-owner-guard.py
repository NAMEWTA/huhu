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



def unused(p):
    return not p.exists() and not p.is_symlink()

def command_for_scope(scope, stage, qa, root):
    """Actual narrow command policy; controls import this function, no process launch."""
    product=root/"product"
    store="--store-dir="+str(root/"pnpm-store")
    third=scope["newProductPathsThird"]; fourth=scope["newProductPathsFourth"]
    t=scope["formatSelectionThirdOld"][0]
    final=sorted(set([t,*third,*fourth]))
    fixed={
        "create-product":["git","worktree","add","--detach",str(product),scope["productSource"]],
        "pnpm-version":["pnpm","--version"],
        "pnpm-store":["pnpm","store","path",store],
        "frozen-install":["pnpm","install","--frozen-lockfile",store],
        "vitest-version":["pnpm","exec","vitest","--version"],
        "third-old-format":["pnpm","exec","oxfmt",*scope["formatSelectionThirdOld"]],
        "third-new-format":["pnpm","exec","oxfmt",*scope["formatSelectionThirdNew"]],
        "third-new-lint":["pnpm","exec","oxlint","-c","oxlint.json",*sorted(set([t,*third]))],
        "fourth-old-format":["pnpm","exec","oxfmt",*scope["formatSelectionFourthOld"]],
        "fourth-new-format":["pnpm","exec","oxfmt",*scope["formatSelectionFourthNew"]],
        "fourth-new-lint":["pnpm","exec","oxlint","-c","oxlint.json",*final],
    }
    pre=scope.get("preControlPlan",{})
    if stage=="pre-node-version":return ["node","--version"]
    for name in pre.get("syntax",[]):
        if stage=="pre-syntax-"+Path(name).stem:return ["node","--check",str(qa/".github/scripts"/name)]
    if stage=="pre-python-contract":return ["python3",str(qa/".github/scripts/workbench-sync-owner-python-controls.py")]
    if stage=="pre-js-contract":return ["node",str(qa/".github/scripts/workbench-sync-owner-controls.mjs")]
    if stage in fixed:
        return fixed[stage]
    for row in scope["proposedTests"]:
        if row["stage"]==stage:
            return ["pnpm","exec","vitest","run",*row["files"],
                    "--maxWorkers=1","--minWorkers=1","--reporter=default","--reporter=json",
                    "--reporter="+str(qa/".github/scripts/workbench-sync-owner-reporter.mjs"),
                    "--outputFile.json="+str(root/(stage+".json"))]
    return None

def command_allowed(scope, stage, qa, root, argv):
    expected=command_for_scope(scope,stage,qa,root)
    return expected is not None and argv==expected


def precontrol_allowed(scope, identity, proof, actual):
    """Pure policy used by the actual guard, independently exercised by controls."""
    try:
        plan=scope["preControlPlan"]
        if (set(proof)!=set(("protocol","source","candidate","run","attempt","node","actualPython","actualJS","stages","allPassed")) or
            proof["protocol"]!=1 or any(proof[k]!=v for k,v in identity.items()) or
            proof["actualPython"]!=plan["expectedPython"] or proof["actualJS"]!=plan["expectedJS"] or
            [x["stage"] for x in proof["stages"]]!=plan["stages"] or
            set(actual)!=set(plan["stages"]) or proof["allPassed"] is not True):
            return False
        for row in proof["stages"]:
            label=row["stage"]; log, receipt, resources=actual[label]
            if set(row)!={"stage","logSha256","supervisorSha256","resourcesSha256"} or hashlib.sha256(log).hexdigest()!=row["logSha256"] or hashlib.sha256(receipt).hexdigest()!=row["supervisorSha256"] or hashlib.sha256(resources).hexdigest()!=row["resourcesSha256"]:
                return False
            v=json.loads(receipt)
            if (v.get("protocol")!=1 or v.get("outcome")!="child-exit" or v.get("exitCode")!=0 or
                v.get("rootExitCode")!=0 or v.get("drained") is not True):
                return False
            samples=[json.loads(x) for x in resources.splitlines()]
            if (len(samples)<2 or samples[0].get("kind")!="before" or samples[-1].get("kind")!="after" or
                any(x.get("kind")!="running" for x in samples[1:-1]) or samples[0].get("availableGiB",0)<10 or
                not samples[0].get("volumes") or any(x.get("freeGiB",0)<40 for x in samples[0]["volumes"])):
                return False
            previous=samples[0].get("oomCounters");low=0
            if not isinstance(previous,dict) or not previous:return False
            for row_sample in samples:
                if row_sample.get("diskQualified") is not True or row_sample.get("oomCounters")!=previous:return False
                mem=row_sample.get("availableGiB");volumes=row_sample.get("volumes")
                if not isinstance(mem,(int,float)) or isinstance(mem,bool) or mem<0 or not isinstance(volumes,list) or not volumes:return False
                low=low+1 if mem<3 else 0
                if low>=2:return False
            result=log.decode("utf-8").strip()
            if label=="pre-node-version":
                if not re.fullmatch(r"v24\.\d+\.\d+",result) or result!=proof["node"]:return False
            elif label=="pre-python-contract":
                if json.loads(result)!=plan["expectedPython"]:return False
            elif label=="pre-js-contract":
                if json.loads(result)!=plan["expectedJS"]:return False
            elif result:return False
        return True
    except (ValueError,TypeError,KeyError,AttributeError):
        return False

def main():
    if (os.environ.get("GITHUB_EVENT_NAME"), os.environ.get("GITHUB_REF"), os.environ.get("RUNNER_ENVIRONMENT")) != (
        "push", "refs/heads/qa/workbench-delivery-a22-sync-owners-34-r5-20261225", "github-hosted"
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

    # Exact distinct A22 source QA; original subreaper lifecycle above/below
    # remains byte-identical except this workflow's fixed ref and command set.
    argv = sys.argv[1:]
    qa = Path(os.environ["GITHUB_WORKSPACE"]).resolve()
    scope_path = qa / ".github/scripts/workbench-sync-owner-scope.json"
    if scope_path.is_symlink() or scope_path.resolve() != scope_path:
        finish("setup-failed", 125, True)
    scope = json.loads(scope_path.read_text())
    revision = scope.get("productSource")
    if (scope.get("status") != "BOUND-REVIEWED-PRECONTROLS-REQUIRED" or
        scope.get("qualificationReviewed") is not True or scope.get("preControlRequired") is not True or
        revision != "061368e6183738c78df86cd93b538c768e399dfc" or
        scope.get("productTree") != "35c2836f3824fb18b219a2b23dc479a1922b60ca" or
        "ELECTRON_RENDERER_URL" in os.environ):
        finish("setup-failed", 125, True)
    run_name = "u3-" + os.environ["GITHUB_RUN_ID"] + "-" + os.environ["GITHUB_RUN_ATTEMPT"]
    root = Path(os.environ["RUNNER_TEMP"]).resolve() / run_name
    product = root / "product"
    scratch = root / "s"
    store_dir = root / "pnpm-store"
    report_dir = root / "public"
    if (root.resolve() != root or root.is_symlink() or not root.is_dir() or
        Path(os.environ["HUHU_QA_REPORT_DIR"]) != root or
        Path(os.environ["HUHU_QA_PRODUCT_DIR"]) != product or
        Path(os.environ["HUHU_QA_PUBLIC_DIR"]) != report_dir or
        Path(os.environ["npm_config_store_dir"]) != store_dir or
        any(p.resolve() != p or p.is_symlink() or not p.is_dir()
            for p in (scratch, store_dir, report_dir)) or
        any(os.environ.get(k) != str(scratch) for k in ("HUHU_QA_SCRATCH_DIR", "TMPDIR", "TMP", "TEMP"))):
        finish("setup-failed", 125, True)
    stage = os.environ.get("HUHU_SYNC_OWNER_STAGE")
    if (not command_allowed(scope, stage, qa, root, argv) or
        supervisor_receipt != root / (stage + "-supervisor.json") or
        stop != root / (stage + ".stop") or not unused(supervisor_receipt) or not unused(stop)):
        finish("setup-failed", 125, True)
    is_pre=stage in scope["preControlPlan"]["stages"]
    if is_pre or stage == "create-product":
        if Path.cwd() != qa or not unused(product):
            finish("setup-failed", 125, True)
    elif Path.cwd() != product or product.resolve() != product or product.is_symlink():
        finish("setup-failed", 125, True)
    # Do not trust the parent alone: compare precontrol proof with actual
    # owned log/exit receipts from the same workflow, no process/system scans.
    if not is_pre:
        phase=root/"precontrol.json"
        try:
            if not phase.is_file() or phase.is_symlink() or phase.resolve()!=phase or phase.stat().st_size>65536:
                raise RuntimeError("precontrol absent")
            proof=json.loads(phase.read_text())
            actual={}
            for label in scope["preControlPlan"]["stages"]:
                log=root/(label+".log");receipt=root/(label+"-supervisor.json");resources=report_dir/(label+"-resources.jsonl")
                for file in (log,receipt,resources):
                    if file.is_symlink() or not file.is_file() or file.resolve()!=file or file.stat().st_size>65536:
                        raise RuntimeError("wrong phase source receipt")
                actual[label]=(log.read_bytes(),receipt.read_bytes(),resources.read_bytes())
            phase_identity={"source":revision,"candidate":os.environ["GITHUB_SHA"],"run":os.environ["GITHUB_RUN_ID"],"attempt":os.environ["GITHUB_RUN_ATTEMPT"]}
            if not precontrol_allowed(scope,phase_identity,proof,actual):raise RuntimeError("precontrol identity, outcomes or receipts absent or changed")
        except (OSError,ValueError,TypeError,KeyError,RuntimeError):
            finish("setup-failed",125,True)
    if stage in {v["stage"] for v in scope["proposedTests"]}:
        case = root / (stage + ".json")
        finish_file = root / (stage + "-vitest-receipt.json")
        if (os.environ.get("HUHU_SYNC_OWNER_VITEST_RECEIPT") != str(finish_file) or
            not unused(finish_file) or not unused(case)):
            finish("setup-failed", 125, True)
    child_env = os.environ.copy()
    child_env.update(GIT_CONFIG_NOSYSTEM="1", GIT_CONFIG_GLOBAL="/dev/null",
                     GIT_CONFIG_COUNT="0", GIT_OPTIONAL_LOCKS="0",
                     NO_PROXY="localhost,127.0.0.1,::1")
    child_env.pop("GIT_CONFIG_PARAMETERS",None)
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
