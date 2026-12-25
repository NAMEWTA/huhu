"""Dedicated subreaper for the exact Linux hosted QA run; no elevation or global kill."""
import ctypes
import hashlib
import json
import os
import re
import signal
import subprocess
import sys
import time
from pathlib import Path

A12_REF = 'refs/heads/qa/workbench-delivery-a12-final-window-attribution-20261225-r6-1'
A12_PRODUCT = '4f312523a8ff449fedcb2c8bc3bc7bb735721f05'
A12_DRIVER = {'browser.mjs': '3e5b05ee857b5a64acadb3f47ead8267454a297751298f8678caf398de9252e0', 'editor.mjs': '4a76ab40548b99f2ac247ffd44b89bea11d804806374933ec987ee437e0bd4a9', 'engine.mjs': '91d58579294f1c096caec71520b943d14cae6a1fddcc08e8bdc067fe81d87a6b', 'external.mjs': 'a03001020b81c7f0baec08a55767c28cf96abda601b19d1735950f088e053416', 'observations.mjs': 'a4dd43d34a3a01860201c8db28a138ef2b53173ea5ffc4c969e935916ee2a4fe', 'packages.mjs': '627f50a34ec7b32e2c8132f2c67cf4db689ddf5e0abb4fedcceaf416d8beb8d9', 'restricted.mjs': 'e1faf80ba764b1fc25a304ce4a89415a786ba225fb1a12618e670fd3ff40d008', 'run.mjs': '74b12482238dc4677244ec5f0498a7850f32cdc3312680e70514c4b2a6349cfd', 'search.mjs': '78f66c4eea64446875f15784af71bbe9c0f6b7a44defa4e1f043d3a40a40b476', 'sftp-entry.mjs': 'e5ffaeb24511f7b64b322fd5c49b8407da8f26b7152dcd15e4cf5507fa669f77', 'worker.mjs': '55a93036ff9ae67b60165d1bcdb3a2d7067c4f48722608cdcc3f58a18c846b70'}
A12_STAGED_DRIVER = {'browser.mjs': '3e5b05ee857b5a64acadb3f47ead8267454a297751298f8678caf398de9252e0', 'editor.mjs': '4a76ab40548b99f2ac247ffd44b89bea11d804806374933ec987ee437e0bd4a9', 'engine.mjs': '9898ac35404a068e437883120c70d3e01204fa6b7faed0d976d19b233cb53cd8', 'external.mjs': 'a03001020b81c7f0baec08a55767c28cf96abda601b19d1735950f088e053416', 'native-receipt-probe.mjs': 'fa5bc77b3840729342051d43de5bdba2b3b250804cb2d6a16552076dd0f979f3', 'observations.mjs': 'a4dd43d34a3a01860201c8db28a138ef2b53173ea5ffc4c969e935916ee2a4fe', 'packages.mjs': '627f50a34ec7b32e2c8132f2c67cf4db689ddf5e0abb4fedcceaf416d8beb8d9', 'restricted.mjs': 'e1faf80ba764b1fc25a304ce4a89415a786ba225fb1a12618e670fd3ff40d008', 'run.mjs': '74b12482238dc4677244ec5f0498a7850f32cdc3312680e70514c4b2a6349cfd', 'search.mjs': '78f66c4eea64446875f15784af71bbe9c0f6b7a44defa4e1f043d3a40a40b476', 'sftp-entry.mjs': 'e5ffaeb24511f7b64b322fd5c49b8407da8f26b7152dcd15e4cf5507fa669f77', 'staged-index-probe.mjs': '04eac183191b4772292727e73d70d8ed0defb0773e1c4a81647c56f2fd0545fc', 'worker.mjs': '55a93036ff9ae67b60165d1bcdb3a2d7067c4f48722608cdcc3f58a18c846b70'}
A12_STAGED_ASSETS = {'.github/scripts/a12-staged-attribution/driver-manifest.json': 'bab94b3a9ef31570adc67a4bce4eb49eb2571c5a08ea63730d376be3532568b4', '.github/scripts/a12-staged-attribution/driver-patches.json': '2458776a207d5b77f66a199a608a3c6c59e1cc4f6eeef11fd3505cd12638be59', '.github/scripts/a12-staged-attribution/materialize-staged-driver.mjs': '45b9680c9907dd5226c6e706712bd0564a4482813389543b07b6743de404b338', '.github/scripts/a12-staged-attribution/native-receipt-probe.mjs': 'fa5bc77b3840729342051d43de5bdba2b3b250804cb2d6a16552076dd0f979f3', '.github/scripts/a12-staged-attribution/qualify-native-receipt.mjs': 'e431555a5e71e5bcd560cab042c5f16ea53bfcbbb02c131cc6d3232b59e306f4', '.github/scripts/a12-staged-attribution/qualify-staged-attribution.mjs': 'de2046d72356f35838656d7527e379d9b945bf3511f633b2e3f1b3a3518f6c62', '.github/scripts/a12-staged-attribution/staged-index-probe.mjs': '04eac183191b4772292727e73d70d8ed0defb0773e1c4a81647c56f2fd0545fc', '.github/scripts/a12-staged-attribution/workbench-a12-watch-summary.mjs': 'e54e2575db692b39a88b3c3e5d61482d95eaa0da04ec511ec475e07603d45ddf'}
A12_UNITS = {'unit-prepared-lane': ('packages/vault/test/watch-prepared-lane.test.ts', '3d90c3a2037abb406a268bf504eeba836c8c779d8797523c72e0681c39482a1b'), 'unit-staged-creation': ('packages/vault/test/watch-staged-creation.test.ts', 'c5be5d6a2f2c5e4ddb71bcc053f6f037adfe9ecc20d804d956286c779fffa878'), 'unit-index-health': ('packages/kernel/test/index-health.test.ts', 'be0994655fc7f60b3fb5c3de1de076be9a098269b8c38f01aa15e74b0bc984b4'), 'unit-creation-transaction': ('packages/vault/test/watcher-creation-transaction.test.ts', '722f8d8986a481ad7937826cc602276b3831cadf01fd1df9b3f9c0a26cf14370'), 'unit-local-comparison': ('packages/vault/test/watcher-local-comparison.test.ts', '17016b67371f750e755a505b6d11ad3ae1ac37ea08798cb0d33d1d4725b82f14'), 'unit-watcher': ('packages/vault/test/watcher.test.ts', 'b46c2661603376c5c2f5a89a04406ac2161c8ea09b88fe92f04ab4a8b72a10ec'), 'unit-prepared-fanout': ('apps/engine/test/watch-prepared-fanout.test.ts', '4c6a956783cd135bc316b8c33ec7c31019cc96177553b9611a83373234686a0a'), 'unit-final-relative': ('packages/vault/test/watch-final-relative.test.ts', 'a7321b913157772893cb3a6d8bffb4f54702e115cad25944d27cc3b7345d1301'), 'unit-engine-watch-index-health': ('apps/engine/test/watch-index-health.test.ts', '67d5d8beb9982f3a22844c3d193a2f1164f2974640550b21b68b2fd705a5e40e'), 'unit-native-fresh-snapshot': ('packages/vault/test/watch-native-fresh-snapshot.test.ts', 'efce0953c6e3439487035b9c5f9224c7ae5b65274c9a968710850f118b334ad1'), 'unit-fresh-byte-bound': ('packages/vault/test/watch-fresh-byte-bound.test.ts', 'ccd5a3e9b23901be5486177ef7cf2c0b36a00c0a541fa6fd240bf78abaaee14f'), 'unit-fresh-fts-multirow': ('packages/vault/test/watch-fresh-fts-multirow.test.ts', '73e8d72943a388294d74ee2678f09a5846841ffd53badfb38eea19712866beff'), 'unit-fresh-search-syntax': ('packages/kernel/test/search-path-syntax-integration.test.ts', 'a9252e8fe2c9d5d0aa9ca1db5893e2a9396ccedda9418bc7048a40ac603dcfa2')}
A12_REPORTER_SHA = '1478b0685be58cc7e07e75a722a295509b2e37d049cb8bd7a96735210b49d023'

A12_FANOUT_TESTS = '6da29d82ff9dd4402257a2eaa775e2484cdaaf93'
A12_RED_UNITS = {'red-private-projection': ('packages/vault/test/watch-staged-creation.test.ts', 'c5be5d6a2f2c5e4ddb71bcc053f6f037adfe9ecc20d804d956286c779fffa878'), 'red-final-relative': ('packages/vault/test/watch-final-relative.test.ts', 'a7321b913157772893cb3a6d8bffb4f54702e115cad25944d27cc3b7345d1301')}

def command_allowed(argv, env, cwd):
    """Exact controller-to-subprocess command boundary for the new owned lane."""
    try:
        if (
            (env["GITHUB_ACTIONS"], env["GITHUB_EVENT_NAME"], env["GITHUB_REF"],
             env["RUNNER_ENVIRONMENT"], env["RUNNER_OS"], env["RUNNER_ARCH"],
             env["HUHU_ADMISSION_RUNNER_LABEL"]) !=
            ("true", "push", A12_REF, "github-hosted", "Linux", "X64", "ubuntu-22.04")
            or env["GITHUB_REPOSITORY"].lower() != "namewta/huhu"
            or not re.fullmatch(r"[a-f0-9]{40}", env["GITHUB_SHA"])
            or not re.fullmatch(r"[0-9]+", env["GITHUB_RUN_ID"])
            or not re.fullmatch(r"[0-9]+", env["GITHUB_RUN_ATTEMPT"])
        ):
            return False
        qa = Path(env["GITHUB_WORKSPACE"]).resolve()
        parent = Path(env["RUNNER_TEMP"]).resolve()
        owned = parent / ("huhu-a12-final-window-attribution-r6-1-" + env["GITHUB_RUN_ID"] + "-" + env["GITHUB_RUN_ATTEMPT"])
        product = owned / "product"
        scratch = owned / "scratch"
        public = owned / "public"
        store_base = owned / "pnpm-store"
        original = scratch / "e2"
        staged = scratch / "e2staged"
        stage = env["HUHU_QA_STAGE"]
        driver = staged if stage == "wstagedprofile" else original
        driver_inventory = A12_STAGED_DRIVER if stage == "wstagedprofile" else A12_DRIVER
        def ordinary_dir(p):
            return p.is_dir() and not p.is_symlink() and p.resolve(strict=True) == p
        def ordinary_file(p, expected):
            return (p.is_file() and not p.is_symlink() and p.resolve(strict=True) == p and
                    hashlib.sha256(p.read_bytes()).hexdigest() == expected)
        if not all(ordinary_dir(p) for p in (qa, owned, scratch, public, store_base, driver)):
            return False
        if (
            Path(env["HUHU_QA_REPORT_DIR"]) != owned
            or Path(env["HUHU_QA_PRODUCT_DIR"]) != product
            or Path(env["HUHU_QA_SCRATCH_DIR"]) != scratch
            or Path(env["HUHU_QA_PUBLIC_DIR"]) != public
            or Path(env["npm_config_store_dir"]) != store_base
            or Path(env["HUHU_QA_E2_DRIVER_DIR"]) != driver
            or any(Path(env[k]) != scratch for k in ("TMPDIR", "TMP", "TEMP"))
        ):
            return False
        if sorted(p.name for p in driver.iterdir()) != sorted(driver_inventory) or not all(
            ordinary_file(driver/name, expected) for name,expected in driver_inventory.items()
        ):
            return False
        if not all(ordinary_file(qa/name, expected) for name,expected in A12_STAGED_ASSETS.items()):
            return False
        if stage == "materialize-staged" and (staged.exists() or staged.is_symlink()):
            return False
        b = A12_PRODUCT
        red = A12_FANOUT_TESTS
        store = "--store-dir=" + str(store_base)
        stop = owned / (stage + ".stop")
        supervisor = owned / (stage + "-supervisor.json")
        case_keys = ("HUHU_QA_CASE_STAGE", "HUHU_QA_CASE_SHA", "HUHU_QA_CASE_FILE", "HUHU_QA_VITEST_RECEIPT")
        reporter = qa / ".github/scripts/workbench-a12-unit-report.mjs"
        if not ordinary_file(reporter, A12_REPORTER_SHA):
            return False
        stages = {
            "create-product": ("", red, qa, ["git", "worktree", "add", "--detach", str(product), red]),
            "pnpm-version": (red, red, product, ["pnpm", "--version"]),
            "pnpm-store": (red, red, product, ["pnpm", "store", "path", store]),
            "frozen-install": (red, red, product, ["pnpm", "install", "--frozen-lockfile", store]),
            "vitest-version": (red, red, product, ["pnpm", "exec", "vitest", "--version"]),
            "checkout-product": (red, b, product, ["git", "checkout", "--detach", b]),
            "materialize-staged": (b,b,product,["node",str(qa/".github/scripts/a12-staged-attribution/materialize-staged-driver.mjs"),str(qa),str(scratch)]),
            "wbase": (b, b, product, ["node",str(original/"run.mjs"),"--root",str(product),"--phase","watch",
                                      "--label","wbase","--power","unknown","--idle","shared","--timeout-sec","1200",
                                      "--resource-budget","10,3,40,10"]),
            "wstagedprofile": (b,b,product,["node",str(staged/"run.mjs"),"--root",str(product),"--phase","watch",
                                      "--label","wstagedprofile","--power","unknown","--idle","shared","--timeout-sec","1200",
                                      "--resource-budget","10,3,40,10"]),
        }
        unit = A12_RED_UNITS.get(stage) or A12_UNITS.get(stage)
        if unit:
            target = red if stage in A12_RED_UNITS else b
            unit_file, source_hash = unit
            output = owned / (stage + ".json")
            receipt = owned / (stage + "-vitest-receipt.json")
            if (
                env["HUHU_QA_CASE_STAGE"] != stage or env["HUHU_QA_CASE_SHA"] != target
                or env["HUHU_QA_CASE_FILE"] != unit_file
                or Path(env["HUHU_QA_VITEST_RECEIPT"]) != receipt
                or not ordinary_file(product/unit_file, source_hash)
                or any(p.exists() or p.is_symlink() for p in (output, receipt))
                or len({output,receipt,supervisor,stop}) != 4
            ):
                return False
            stages[stage] = (target,target,product,["pnpm","exec","vitest","run",unit_file,"--maxWorkers=1","--minWorkers=1",
                 "--reporter=default","--reporter=json","--reporter="+str(reporter),"--outputFile.json="+str(output)])
        elif any(k in env for k in case_keys):
            return False
        if stage not in stages:
            return False
        before,after,directory,expected = stages[stage]
        return (
            env["HUHU_QA_STAGE_BEFORE"] == before and env["HUHU_QA_STAGE_AFTER"] == after
            and Path(cwd) == directory and argv == expected
            and ((not product.exists() and not product.is_symlink()) if stage == "create-product" else ordinary_dir(product))
            and Path(env["HUHU_QA_STOP_FILE"]) == stop and Path(env["HUHU_QA_SUPERVISOR_FILE"]) == supervisor
            and not any(p.exists() or p.is_symlink() for p in (stop,supervisor))
        )
    except (KeyError, OSError, TypeError, ValueError, RuntimeError):
        return False


def main():
    if not command_allowed(sys.argv[1:], os.environ, Path.cwd()):
        print("unexpected hosted guard context or command", file=sys.stderr)
        raise SystemExit(125)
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

    # No shell, no additional commands. The actual predicate above bound the
    # argv, owned stage, product source and frozen driver before any side effect.
    argv = sys.argv[1:]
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
