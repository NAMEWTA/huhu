"""Wait for this fixture's GIO services and nested mounts to disappear."""

import os
from pathlib import Path
import sys
import time


def resources(session):
    markers = {
        os.fsencode("HUHU_UI09_IME=" + session),
        os.fsencode("XDG_RUNTIME_DIR=" + session + "/runtime"),
        os.fsencode("HOME=" + session + "/home"),
    }
    for process in Path("/proc").glob("[0-9]*"):
        try:
            if process.stat().st_uid != os.getuid():
                continue
            name = (process / "comm").read_text().strip()
            # Linux truncates comm to 15 characters, including xdg-document-portal.
            if not name.startswith(("gvfs", "xdg-document-po", "xdg-desktop-por")):
                continue
            if markers.intersection((process / "environ").read_bytes().split(b"\0")):
                yield f"process {process.name} ({name})"
        except (FileNotFoundError, ProcessLookupError):
            continue

    # mktemp gives this path no whitespace or mountinfo escape characters.
    with open("/proc/self/mountinfo", encoding="utf-8") as mounts:
        for line in mounts:
            target = line.split()[4]
            if target == session or target.startswith(session + "/"):
                yield "mount " + target


session = sys.argv[1]
deadline = time.monotonic() + 15
while True:
    busy = list(resources(session))
    if not busy:
        break
    if time.monotonic() >= deadline:
        sys.exit(f"Keeping {session}: " + ", ".join(busy))
    time.sleep(0.25)
