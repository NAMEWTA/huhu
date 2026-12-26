"""Drain only children of this hosted Linux release-stage process."""
import ctypes
import json
import os
from pathlib import Path
import subprocess
import sys
import time

def main():
    if len(sys.argv) != 2 or sys.argv[1] not in {
        "appimage", "cli", "unpacked-stock", "appimage-credentials", "server"
    }:
        raise SystemExit("unknown owned release stage")
    mode = sys.argv[1]
    env = os.environ
    if not (
        sys.platform == "linux" and env.get("GITHUB_ACTIONS") == "true" and
        env.get("RUNNER_ENVIRONMENT") == "github-hosted" and env.get("RUNNER_OS") == "Linux" and
        env.get("GITHUB_REPOSITORY", "").lower() == "namewta/huhu" and
        env.get("GITHUB_JOB") == ("linux-server" if mode == "server" else "package") and
        env.get("GITHUB_WORKFLOW_REF") ==
        env["GITHUB_REPOSITORY"] + "/.github/workflows/release.yml@" + env["GITHUB_REF"]
    ):
        raise SystemExit("owned release job identity absent")
    # PR_SET_CHILD_SUBREAPER: waitpid(-1) sees only our own children and
    # descendants reparented to this process. No system PID enumeration.
    libc = ctypes.CDLL(None, use_errno=True)
    if libc.prctl(36, 1, 0, 0, 0) != 0:
        raise OSError(ctypes.get_errno(), "failed to establish owned child reaping")
    script = {
        "appimage": "run-release-linux-smoke.mjs", "cli": "run-release-linux-smoke.mjs",
        "unpacked-stock": "run-release-linux-packaged.mjs", "appimage-credentials": "run-release-linux-packaged.mjs",
        "server": "run-release-linux-server.mjs",
    }[mode]
    cmd = ["node", "scripts/" + script] + ([] if mode == "server" else [mode])
    child = subprocess.Popen(cmd)
    timed_out = False
    try:
        code = child.wait(timeout=25 * 60)
    except subprocess.TimeoutExpired:
        timed_out = True
        # Only the original live Popen handle is eligible for escalation.
        child.terminate()
        try:
            code = child.wait(timeout=5)
        except subprocess.TimeoutExpired:
            child.kill()
            code = child.wait(timeout=5)
    deadline = time.monotonic() + 30
    reaped = 0
    drained = False
    while time.monotonic() <= deadline:
        try:
            pid, _ = os.waitpid(-1, os.WNOHANG)
        except ChildProcessError:
            drained = True
            break
        if pid == 0:
            time.sleep(0.05)
        else:
            reaped += 1
    receipt = {
        "stage": mode, "source": env["GITHUB_SHA"], "exitCode": code,
        "ownedChildrenDrained": drained, "timedOut": timed_out, "adoptedChildrenReaped": reaped,
    }
    Path("test-results").mkdir(exist_ok=True)
    with (Path("test-results") / ("release-owned-" + mode + ".json")).open("x") as out:
        json.dump(receipt, out)
        out.write("\n")
    # If a child remains, do not clean private roots or signal unknown pids.
    # The isolated hosted job fails; VM teardown is not reported as drainage.
    return 0 if code == 0 and drained and not timed_out else 124 if not drained or timed_out else 1

if __name__ == "__main__":
    sys.exit(main())
