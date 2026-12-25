"""Dedicated subreaper for the exact Linux hosted QA run; no elevation or global kill."""
import ctypes
import hashlib
import json
import os
import re
import signal
import select
import subprocess
import sys
import time
from pathlib import Path

A20_PRODUCT = "601b16f851603b842ecc65cd9b742a064592b2b5"
A20_OLD = "a5cc6e01ec5bc1aaaccc99e72ac1e78602890491"
A20_UNIT_FILES = {'unit-window': 'plugins/ssh/test/file-table-virtual.test.tsx', 'unit-window-lifecycle': 'plugins/ssh/test/file-table-window-lifecycle.test.tsx', 'unit-menu-handoff': 'plugins/ssh/test/file-table-menu-handoff.test.tsx', 'unit-files-panel': 'plugins/ssh/test/files-panel.test.tsx', 'unit-terminal-view': 'packages/ui/test/terminal-view.test.tsx', 'unit-device-preferences': 'plugins/ssh/test/device-preferences-absent.test.tsx', 'unit-host-sidebar': 'plugins/ssh/test/host-sidebar.test.tsx', 'unit-vault-preferences': 'plugins/ssh/test/preferences.engine.test.ts', 'unit-column-header': 'plugins/ssh/test/file-table-column-header.test.tsx', 'unit-column-header-old': 'plugins/ssh/test/file-table-column-header.test.tsx'}
A20_BROWSER_SPECS = {'browser-native-sftp':'tests/e2e/ssh/sftp-virtual-table.spec.ts:7'}
A20_REF = "refs/heads/qa/workbench-delivery-a20-sftp-r8-header-owner-20261225"
A20_DRIVER = {'browser.mjs': '3e5b05ee857b5a64acadb3f47ead8267454a297751298f8678caf398de9252e0', 'editor.mjs': '4a76ab40548b99f2ac247ffd44b89bea11d804806374933ec987ee437e0bd4a9', 'engine.mjs': '91d58579294f1c096caec71520b943d14cae6a1fddcc08e8bdc067fe81d87a6b', 'external.mjs': 'a03001020b81c7f0baec08a55767c28cf96abda601b19d1735950f088e053416', 'observations.mjs': 'a4dd43d34a3a01860201c8db28a138ef2b53173ea5ffc4c969e935916ee2a4fe', 'packages.mjs': '627f50a34ec7b32e2c8132f2c67cf4db689ddf5e0abb4fedcceaf416d8beb8d9', 'restricted.mjs': 'e1faf80ba764b1fc25a304ce4a89415a786ba225fb1a12618e670fd3ff40d008', 'run.mjs': '74b12482238dc4677244ec5f0498a7850f32cdc3312680e70514c4b2a6349cfd', 'search.mjs': '78f66c4eea64446875f15784af71bbe9c0f6b7a44defa4e1f043d3a40a40b476', 'sftp-entry.mjs': '0f056f9e5c47f59fb085a14d092772dacc364e52c9f2786c5bdbfc0509eb2f4b', 'worker.mjs': '55a93036ff9ae67b60165d1bcdb3a2d7067c4f48722608cdcc3f58a18c846b70'}


A20_DIAGNOSTIC_DRIVER = {'browser.mjs': 'dfbc8f9ef014a4c612a37307d535f2c9b6c480d11da6aa5c814da803d8485118', 'editor.mjs': '4a76ab40548b99f2ac247ffd44b89bea11d804806374933ec987ee437e0bd4a9', 'engine.mjs': '91d58579294f1c096caec71520b943d14cae6a1fddcc08e8bdc067fe81d87a6b', 'external.mjs': 'a03001020b81c7f0baec08a55767c28cf96abda601b19d1735950f088e053416', 'observations.mjs': 'a4dd43d34a3a01860201c8db28a138ef2b53173ea5ffc4c969e935916ee2a4fe', 'packages.mjs': '627f50a34ec7b32e2c8132f2c67cf4db689ddf5e0abb4fedcceaf416d8beb8d9', 'restricted.mjs': 'e1faf80ba764b1fc25a304ce4a89415a786ba225fb1a12618e670fd3ff40d008', 'run.mjs': '74b12482238dc4677244ec5f0498a7850f32cdc3312680e70514c4b2a6349cfd', 'search.mjs': '78f66c4eea64446875f15784af71bbe9c0f6b7a44defa4e1f043d3a40a40b476', 'sftp-entry.mjs': '8ebd0fb4e2c4e6b83168620f9dc6eca2c3c75db991970aadc0379ab4272505c8', 'worker.mjs': '55a93036ff9ae67b60165d1bcdb3a2d7067c4f48722608cdcc3f58a18c846b70'}
A20_PAIRED_DRIVER = {'browser.mjs': '9f800ac89a810b73f123b841cb668888566525f2a09e2d8ad01555903a778c75', 'editor.mjs': '4a76ab40548b99f2ac247ffd44b89bea11d804806374933ec987ee437e0bd4a9', 'engine.mjs': '91d58579294f1c096caec71520b943d14cae6a1fddcc08e8bdc067fe81d87a6b', 'external.mjs': 'a03001020b81c7f0baec08a55767c28cf96abda601b19d1735950f088e053416', 'observations.mjs': 'a4dd43d34a3a01860201c8db28a138ef2b53173ea5ffc4c969e935916ee2a4fe', 'packages.mjs': '627f50a34ec7b32e2c8132f2c67cf4db689ddf5e0abb4fedcceaf416d8beb8d9', 'restricted.mjs': 'e1faf80ba764b1fc25a304ce4a89415a786ba225fb1a12618e670fd3ff40d008', 'run.mjs': 'ab8032000597105a00783736e4220b87fa89520e210171e38fab5d11a9ddd97d', 'search.mjs': '78f66c4eea64446875f15784af71bbe9c0f6b7a44defa4e1f043d3a40a40b476', 'sftp-entry.mjs': '938bc253c7e1f4c200d3555da58d6cf5ed26bbfe44f4495cbd817dc8f3083f77', 'worker.mjs': '55a93036ff9ae67b60165d1bcdb3a2d7067c4f48722608cdcc3f58a18c846b70'}
NATIVE_OWNER_VARS = ("HUHU_QA_NATIVE_OWNER_PID", "HUHU_QA_NATIVE_OWNER_RECEIPT")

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


def fixture_runtime_budget(scratch):
    return len(str(scratch / "b000000" / "r").encode("utf-8")) + 45 <= 103


def command_allowed(argv, env, cwd, inner=False):
    """Validate exactly the controller's one owned stage, before any child can start."""
    try:
        if (
            (env["GITHUB_ACTIONS"], env["GITHUB_EVENT_NAME"], env["GITHUB_REF"],
             env["RUNNER_ENVIRONMENT"], env["RUNNER_OS"], env["RUNNER_ARCH"],
             env["HUHU_ADMISSION_RUNNER_LABEL"]) !=
            ("true", "push", A20_REF, "github-hosted", "Linux", "X64", "ubuntu-22.04")
            or env["GITHUB_REPOSITORY"].lower() != "namewta/huhu"
            or not re.fullmatch(r"[0-9a-f]{40}", env["GITHUB_SHA"])
            or not re.fullmatch(r"[0-9]+", env["GITHUB_RUN_ID"])
            or not re.fullmatch(r"[0-9]+", env["GITHUB_RUN_ATTEMPT"])
        ):
            return False
        qa = Path(env["GITHUB_WORKSPACE"]).resolve()
        parent = Path(env["RUNNER_TEMP"]).resolve()
        owned = parent / ("s6-" + env["GITHUB_RUN_ID"] + "-" + env["GITHUB_RUN_ATTEMPT"])
        product = owned / "product"
        scratch = owned / "s"
        public = owned / "public"
        store_base = owned / "pnpm-store"
        driver = scratch / "e2"
        diagnostic_driver = scratch / "segments"
        paired_driver = scratch / "paired"
        if not fixture_runtime_budget(scratch):
            return False
        native_home = scratch / "native-home"
        if not all(p.is_dir() and p.resolve() == p and not p.is_symlink()
                   for p in (qa, owned, scratch, public, store_base)):
            return False
        if (
            Path(env["HUHU_QA_REPORT_DIR"]) != owned
            or Path(env["HUHU_QA_PRODUCT_DIR"]) != product
            or Path(env["HUHU_QA_SCRATCH_DIR"]) != scratch
            or Path(env["HUHU_QA_PUBLIC_DIR"]) != public
            or Path(env["npm_config_store_dir"]) != store_base
            or Path(env["HUHU_QA_E2_DRIVER_DIR"]) != driver
            or Path(env["HUHU_QA_E2_DIAGNOSTIC_DIR"]) != diagnostic_driver
            or Path(env["HUHU_QA_E2_PAIRED_DIR"]) != paired_driver
            or any(Path(env[key]) != scratch for key in ("TMPDIR", "TMP", "TEMP"))
        ):
            return False
        stage = env["HUHU_QA_STAGE"]
        b = A20_PRODUCT
        a = A20_OLD
        if not re.fullmatch(r"[0-9a-f]{40}", b):
            return False
        store = "--store-dir=" + str(store_base)
        stop = owned / (stage + ".stop")
        supervisor = owned / (stage + "-supervisor.json")
        case_keys = ("HUHU_QA_CASE_STAGE", "HUHU_QA_CASE_SHA", "HUHU_QA_CASE_FILE", "HUHU_QA_VITEST_RECEIPT")
        reporter_file = qa / ".github/scripts/workbench-a20-report.mjs"
        if stage=="header-source-qualification":
            preflight=qa/".github/scripts/workbench-a20-preflight-runner.mjs"
            return (env.get("HUHU_A20_QUALIFICATION_JOB")=="source" and not inner and Path(cwd)==qa and
                    env["HUHU_QA_STAGE_BEFORE"]==b and env["HUHU_QA_STAGE_AFTER"]==b and
                    argv==["node",str(preflight),"--worker"] and preflight.is_file() and not preflight.is_symlink() and preflight.resolve()==preflight and
                    not product.exists() and not product.is_symlink() and
                    all(not p.exists() and not p.is_symlink() for p in (stop,supervisor)) and
                    Path(env["HUHU_QA_STOP_FILE"])==stop and Path(env["HUHU_QA_SUPERVISOR_FILE"])==supervisor and
                    not any(k in env for k in (*case_keys,*NATIVE_OWNER_VARS,"PLAYWRIGHT_JSON_OUTPUT_FILE")))
        if (env.get("HUHU_A20_QUALIFICATION_JOB")!="main" or env.get("HUHU_A20_PREFLIGHT_SHA")!=env["GITHUB_SHA"] or
            env.get("HUHU_A20_PREFLIGHT_PRODUCT")!=b or env.get("HUHU_A20_PREFLIGHT_TREE")!="85103b0bb4bb39f3d408ad835aa84a0b704a5bf3" or
            env.get("HUHU_A20_PREFLIGHT_CASES")!="5" or not re.fullmatch(r"[a-f0-9]{64}",env.get("HUHU_A20_PREFLIGHT_DIGEST",""))):
            return False
        stages = {
            "create-product": ("", b, qa, ["git", "worktree", "add", "--detach", str(product), b]),
            "pnpm-version": (b, b, product, ["pnpm", "--version"]),
            "pnpm-store": (b, b, product, ["pnpm", "store", "path", store]),
            "frozen-install": (b, b, product, ["pnpm", "install", "--frozen-lockfile", store]),
            "vitest-version": (b, b, product, ["pnpm", "exec", "vitest", "--version"]),
            "product-build": (b, b, product, ["pnpm", "build"]),
            "chromium": (b, b, product, ["pnpm", "exec", "playwright", "install", "chromium"]),
            "header-format": (b,b,product,['pnpm', 'exec', 'oxfmt', '--check', 'plugins/ssh/test/file-table-column-header.test.tsx', 'plugins/ssh/src/ui/FileTable.tsx', 'plugins/ssh/src/ui/FileTableColumnHeader.tsx']),
            "header-lint": (b,b,product,['pnpm', 'exec', 'oxlint', '-c', 'oxlint.json', 'plugins/ssh/test/file-table-column-header.test.tsx', 'plugins/ssh/src/ui/FileTable.tsx', 'plugins/ssh/src/ui/FileTableColumnHeader.tsx']),
            "header-vendor-types": (b,b,product,['pnpm', '--workspace-concurrency=1', '--filter', './vendor/*', 'run', 'build:types']),
            "header-scoped-types": (b,b,product,['pnpm', '--filter', '@huhu/plugin-ssh', 'run', 'typecheck']),
            "header-checkout-old": (b,a,product,["git","checkout","--detach",a]),
            "header-restore-product": (a,b,product,["git","checkout","--detach",b]),
        }
        if stage in ("e2-sftp", "e2-sftp-segments", "e2-sftp-paired"):
            if stage != "e2-sftp":
                previous_cases = public / "e2-sftp-cases.json"
                previous_receipt = owned / "e2-sftp-supervisor.json"
                previous_summary = public / "summary.json"
                if not all(f.is_file() and not f.is_symlink() and f.resolve() == f and f.stat().st_size <= 2*1024*1024
                           for f in (previous_cases, previous_receipt, previous_summary)):
                    return False
                previous = json.loads(previous_cases.read_text())
                receipt = json.loads(previous_receipt.read_text())
                summary = json.loads(previous_summary.read_text())
                rows = [row for row in summary.get("stages",[]) if row.get("name")=="e2-sftp"]
                if (previous.get("productSha")!=b or previous.get("qualified") is not True or
                    previous.get("counts",{}).get("ok")!=11 or len(previous.get("cases",[]))!=5 or
                    not all(row.get("valid") is True for row in previous["cases"]) or
                    receipt.get("protocol")!=1 or receipt.get("outcome")!="child-exit" or
                    receipt.get("rootExitCode")!=0 or receipt.get("exitCode")!=0 or receipt.get("drained") is not True or
                    summary.get("candidate")!=env["GITHUB_SHA"] or summary.get("run")!=env["GITHUB_RUN_ID"] or
                    summary.get("attempt")!=env["GITHUB_RUN_ATTEMPT"] or summary.get("productSource")!=b or len(rows)!=1 or
                    rows[0].get("observedAfter")!=b or rows[0].get("exit",{}).get("code")!=0 or
                    rows[0].get("supervisor",{}).get("drained") is not True or rows[0].get("tests")!=previous):
                    return False
            chosen = driver if stage == "e2-sftp" else paired_driver if stage == "e2-sftp-paired" else diagnostic_driver
            label = "a20sftp" if stage == "e2-sftp" else "a20paired" if stage == "e2-sftp-paired" else "a20segments"
            hashes = A20_DRIVER if stage == "e2-sftp" else A20_PAIRED_DRIVER if stage == "e2-sftp-paired" else A20_DIAGNOSTIC_DRIVER
            if chosen.resolve() != chosen or not chosen.is_dir() or chosen.is_symlink():
                return False
            if sorted(f.name for f in chosen.iterdir()) != sorted(hashes):
                return False
            if not all((chosen/name).is_file() and not (chosen/name).is_symlink() and
                       (chosen/name).resolve() == chosen/name and hashlib.sha256((chosen/name).read_bytes()).hexdigest() == sha
                       for name,sha in hashes.items()):
                return False
            stages[stage]=(b,b,product,["node",str(chosen/"run.mjs"),"--root",str(product),"--phase","sftp","--label",label,
                                        "--power","unknown","--idle","shared","--timeout-sec","1200","--resource-budget","10,3,40,10"])
        unit_file = A20_UNIT_FILES.get(stage)
        browser_spec = A20_BROWSER_SPECS.get(stage)
        browsers = owned / "browsers"
        if Path(env["PLAYWRIGHT_BROWSERS_PATH"]) != browsers or browsers.is_symlink() or browsers.resolve() != browsers:
            return False
        if unit_file:
            unit_sha=a if stage=="unit-column-header-old" else b
            if stage == "unit-vault-preferences":
                prefs_home = scratch / "prefs-home"
                prefs_paths = {"HOME":prefs_home,"USERPROFILE":prefs_home,
                    "XDG_CONFIG_HOME":prefs_home/"config","XDG_CACHE_HOME":prefs_home/"cache",
                    "XDG_DATA_HOME":prefs_home/"data","XDG_STATE_HOME":prefs_home/"state",
                    "XDG_RUNTIME_DIR":prefs_home/"runtime"}
                if not all(Path(env[key]) == value and value.is_dir() and not value.is_symlink() and value.resolve() == value
                           for key,value in prefs_paths.items()):
                    return False
            output = owned / (stage + ".json")
            receipt = owned / (stage + "-vitest-receipt.json")
            if (
                env["HUHU_QA_CASE_STAGE"] != stage
                or env["HUHU_QA_CASE_SHA"] != unit_sha
                or env["HUHU_QA_CASE_FILE"] != unit_file
                or Path(env["HUHU_QA_VITEST_RECEIPT"]) != receipt
                or not reporter_file.is_file() or reporter_file.is_symlink()
                or reporter_file.resolve() != reporter_file
                or not (product / unit_file).is_file()
                or (product / unit_file).resolve() != product / unit_file
                or any(p.exists() or p.is_symlink() for p in (output, receipt))
                or len({output, receipt, supervisor, stop}) != 4
            ):
                return False
            stages[stage] = (unit_sha, unit_sha, product, [
                "pnpm", "exec", "vitest", "run", unit_file,
                "--maxWorkers=1", "--minWorkers=1", "--reporter=default", "--reporter=json",
                "--reporter=" + str(reporter_file), "--outputFile.json=" + str(output),
            ])
        elif any(key in env for key in case_keys):
            return False
        if inner and stage != "browser-native-sftp":
            return False
        if not inner and any(key in env for key in NATIVE_OWNER_VARS):
            return False
        if browser_spec:
            native_paths={"HOME":native_home,"XDG_CONFIG_HOME":native_home/"config","XDG_CACHE_HOME":native_home/"cache",
                          "XDG_DATA_HOME":native_home/"data","XDG_STATE_HOME":native_home/"state","XDG_RUNTIME_DIR":native_home/"runtime"}
            if not all(Path(env[key]) == value and value.is_dir() and value.resolve()==value and not value.is_symlink()
                       for key,value in native_paths.items()):
                return False
            output=owned / (stage + ".json")
            test_path=product / browser_spec.rsplit(":",1)[0]
            if (
                Path(env["PLAYWRIGHT_JSON_OUTPUT_FILE"]) != output
                or output.exists() or output.is_symlink()
                or not test_path.is_file() or test_path.resolve()!=test_path
                or len({output,stop,supervisor})!=3
            ):
                return False
            owner=owned / (stage + "-owner.json")
            owner_script=qa / ".github/scripts/workbench-owned-command.py"
            if (owner.exists() or owner.is_symlink() or not owner_script.is_file() or
                owner_script.resolve()!=owner_script or len({output,stop,supervisor,owner})!=4):
                return False
            if inner and (Path(env[NATIVE_OWNER_VARS[1]]) != owner or not re.fullmatch(r"[1-9][0-9]*",env[NATIVE_OWNER_VARS[0]])):
                return False
            stages[stage]=(b,b,product,["--native-close-owner"] if inner else
                ["python3",str(owner_script),"--native-close-owner"])
        elif "PLAYWRIGHT_JSON_OUTPUT_FILE" in env:
            return False
        if stage not in stages:
            return False
        before, after, expected_cwd, expected_argv = stages[stage]
        if (
            env["HUHU_QA_STAGE_BEFORE"] != before
            or env["HUHU_QA_STAGE_AFTER"] != after
            or Path(cwd) != expected_cwd
            or argv != expected_argv
            or (stage == "create-product" and (product.exists() or product.is_symlink()))
            or (stage != "create-product" and
                (not product.is_dir() or product.is_symlink() or product.resolve() != product))
            or Path(env["HUHU_QA_STOP_FILE"]) != stop
            or Path(env["HUHU_QA_SUPERVISOR_FILE"]) != supervisor
            or any(p.exists() or p.is_symlink() for p in (stop, supervisor))
        ):
            return False
        return True
    except (KeyError, OSError, TypeError, ValueError, RuntimeError):
        return False


def main():
    if (os.environ.get("GITHUB_EVENT_NAME"), os.environ.get("GITHUB_REF"), os.environ.get("RUNNER_ENVIRONMENT")) != (
        "push", "refs/heads/qa/workbench-delivery-a20-sftp-r8-header-owner-20261225", "github-hosted"
    ):
        print("unexpected hosted guard context", file=sys.stderr); raise SystemExit(125)
    argv = sys.argv[1:]
    inner=argv==["--native-close-owner"]
    if not command_allowed(argv, os.environ, Path.cwd(), inner):
        print("exact owned stage rejected", file=sys.stderr, flush=True)
        raise SystemExit(125)
    stop = Path(os.environ["HUHU_QA_STOP_FILE"])
    outer_receipt = Path(os.environ["HUHU_QA_SUPERVISOR_FILE"])
    owner_receipt = Path(os.environ["HUHU_QA_REPORT_DIR"]) / "browser-native-sftp-owner.json"
    supervisor_receipt=owner_receipt if inner else outer_receipt
    runtime_close={"state":"not-started","lateObserved":False,"elapsedMs":0}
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
        if inner:
            value["runtimeClose"]=runtime_close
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
    parent = int(os.environ[NATIVE_OWNER_VARS[0] if inner else "HUHU_QA_SUPERVISOR_PARENT_PID"])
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

    child_env = os.environ.copy()
    if os.environ["HUHU_QA_STAGE"]=="browser-native-sftp" and not inner:
        child_env[NATIVE_OWNER_VARS[0]]=str(own)
        child_env[NATIVE_OWNER_VARS[1]]=str(owner_receipt)
    if inner:
        argv=["dbus-run-session","--","xvfb-run","-a","pnpm","e2e",
              A20_BROWSER_SPECS["browser-native-sftp"],"--workers=1","--reporter=list,json"]
        for key in NATIVE_OWNER_VARS:
            child_env.pop(key,None)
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
    if argv == ["pnpm", "build"]:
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
        if reason is None and inner:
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
            if inner:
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
