"""Dedicated subreaper for the exact Linux hosted QA run; no elevation or global kill."""
import ctypes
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


def expected_commands(qa, own_dir):
    assets = str(qa / ".github" / "scripts" / "workbench-a14-assets-summary.mjs")
    templates = {'install': ['install', '--frozen-lockfile'], 'source-qualification': ['exec', 'node', '@qa-assets', '--source-qualification'], 'owner-projection-qualification': ['exec', 'node', '@qa-assets', '--owner-projection-qualification'], 'r28-property-demand-owner': ['--filter', '@huhu/editor', 'exec', 'vitest', 'run', '-c', 'vitest.vendor.config.ts', '--project', 'ok-app', 'src/vendor/open-knowledge/app/src/components/hosted-property-row-demand.dom.test.tsx', '--maxWorkers=1', '--minWorkers=1', '--reporter=default', '--reporter=json', '@output:r28-property-demand-owner.json'], 'r27-r28-legacy-property-navigation': ['--filter', '@huhu/editor', 'exec', 'vitest', 'run', '-c', 'vitest.vendor.config.ts', '--project', 'ok-app', 'src/vendor/open-knowledge/app/src/components/PropertyPanel.test.tsx', 'src/vendor/open-knowledge/app/src/components/ReadonlyPropertyPanel.dom.test.tsx', 'src/vendor/open-knowledge/app/src/components/FrontmatterRow.enum.dom.test.tsx', 'src/vendor/open-knowledge/app/src/components/AddPropertyRow.add-property-focus.dom.test.tsx', 'src/vendor/open-knowledge/app/src/components/PropertyWidgets.dom.test.tsx', 'src/vendor/open-knowledge/app/src/components/PropertyWidgets.test.ts', 'src/vendor/open-knowledge/app/src/components/PropertyDisclosure.dom.test.tsx', 'src/vendor/open-knowledge/app/src/components/properties-collapsed-store.dom.test.tsx', 'src/vendor/open-knowledge/app/src/components/properties-collapsed-store.test.ts', 'src/vendor/open-knowledge/app/src/comments/property-anchor-click.dom.test.tsx', 'src/vendor/open-knowledge/app/src/editor/SourceEditor.dom.test.tsx', 'src/vendor/open-knowledge/app/src/editor/source-editor-navigation.test.ts', 'src/vendor/open-knowledge/app/src/components/OutlinePanel.query-semantics.test.ts', '--maxWorkers=1', '--minWorkers=1', '--reporter=default', '--reporter=json', '@output:r27-r28-legacy-property-navigation.json'], 'r28-property-anchor-node': ['--filter', '@huhu/editor', 'exec', 'vitest', 'run', '-c', 'vitest.vendor.config.ts', '--project', 'ok-node', 'src/vendor/open-knowledge/app/src/comments/property-anchor-click.test.ts', '--maxWorkers=1', '--minWorkers=1', '--reporter=default', '--reporter=json', '@output:r28-property-anchor-node.json'], 'r29-owner-qualification': ['exec', 'node', '@qa-assets', '--r29-owner-qualification'], 'build': ['build'], 'web-build': ['--filter', '@huhu/web', 'run', 'build'], 'renderer-structure': ['exec', 'node', '@qa-assets', '--renderer'], 'source-asset-inventory': ['exec', 'node', '@qa-assets', '--source-inventory']}
    return {name: [assets if arg == "@qa-assets" else
                    "--outputFile.json=" + str(own_dir / arg.removeprefix("@output:")) if arg.startswith("@output:")
                    else arg for arg in args] for name, args in templates.items()}

def command_allowed(argv, qa, own_dir):
    return any(argv == args for args in expected_commands(qa, own_dir).values())


def main():
    if (os.environ.get("GITHUB_EVENT_NAME"), os.environ.get("GITHUB_REF"), os.environ.get("RUNNER_ENVIRONMENT")) != (
        "push", "refs/heads/qa/workbench-delivery-a14-r29-precommit-stock-20261226", "github-hosted"
    ):
        print("unexpected hosted guard context", file=sys.stderr); raise SystemExit(125)
    run = os.environ["GITHUB_RUN_ID"]
    attempt = os.environ["GITHUB_RUN_ATTEMPT"]
    if not run.isdecimal() or not attempt.isdecimal() or os.environ.get("GITHUB_REPOSITORY","").lower() != "namewta/huhu":
        raise SystemExit(125)
    own_dir = Path(os.environ["RUNNER_TEMP"]).resolve(strict=True) / ("h13-" + run + "-" + attempt)
    product = own_dir / "product"
    qa = Path(os.environ["GITHUB_WORKSPACE"]).resolve(strict=True)
    pin = "e37f61b75c3beecea0842cf9778c891a48e62af1"
    def git(where, *args):
        return subprocess.check_output(["git", "-C", str(where), *args], text=True, timeout=15).strip()
    if (Path.cwd().resolve(strict=True) != product or product.resolve(strict=True) != product or
            git(product, "rev-parse", "HEAD") != pin or git(product, "show", "-s", "--format=%T", "HEAD") != "b0cb7e9452288d6cf5bfcc83037c04743538d306" or
            git(qa, "rev-parse", "HEAD") != os.environ["GITHUB_SHA"] or git(qa, "show", "-s", "--format=%P", "HEAD") != pin or
            git(product, "rev-parse", "--path-format=absolute", "--git-common-dir") != str(qa / ".git")):
        raise SystemExit(125)
    for key in ("HUHU_QA_STOP_FILE","HUHU_QA_SUPERVISOR_FILE"):
        if Path(os.environ[key]).parent != own_dir:
            raise SystemExit(125)
    scratch = own_dir / "s"
    scratch_stat = scratch.lstat()
    if (scratch.resolve(strict=True) != scratch or not scratch.is_dir() or scratch.is_symlink() or
        scratch_stat.st_uid != os.geteuid() or (scratch_stat.st_mode & 0o777) != 0o700 or
        len(os.fsencode(scratch / "b000000" / "r")) + 45 > 103 or
        any(os.environ.get(k) != str(scratch) for k in ("HUHU_QA_SCRATCH_DIR","TMPDIR","TMP","TEMP"))):
        raise SystemExit(125)
    if not command_allowed(sys.argv[1:], qa, own_dir):
        raise SystemExit(125)
    command_env = os.environ.copy()
    if sys.argv[1:] in (["build"], ["--filter", "@huhu/web", "run", "build"]):
        command_env.pop("GITHUB_SHA", None)
    stop = Path(os.environ["HUHU_QA_STOP_FILE"])
    receipt = Path(os.environ["HUHU_QA_SUPERVISOR_FILE"])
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

    child = subprocess.Popen(["pnpm", *sys.argv[1:]], stdin=subprocess.DEVNULL, env=command_env)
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
