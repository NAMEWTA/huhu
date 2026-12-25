"""Extract only a fixed, regular, cryptographically identified release tool."""
import hashlib
import os
from pathlib import Path
import shutil
import sys
import tarfile

tools = {
    "codex": (
        "codex-x86_64-unknown-linux-musl",
        "880819aab735adcf16f36cd628940b9f1e652a36c01d10a5d32f83cc84902971",
        None,
    ),
    "hc": (
        "herdr-core",
        "10efdba04b80f46be9c13a68fc28f9293084456f778f60c49f1ed0e4e6eedbee",
        "c2779a183d8dae5183e08a3492b7fcb24e95d5da26386428365a884a9c02066d",
    ),
}

def digest(file):
    with file.open("rb") as stream:
        h = hashlib.sha256()
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            h.update(chunk)
        return h.hexdigest()

def main():
    if len(sys.argv) != 4 or sys.argv[1] not in tools:
        raise SystemExit("unknown release tool")
    member, expected, archive_hash = tools[sys.argv[1]]
    archive, dest = map(Path, sys.argv[2:])
    if not archive.is_file() or archive.is_symlink() or archive.stat().st_size > 128 * 1024 * 1024:
        raise SystemExit("invalid tool archive")
    if archive_hash and digest(archive) != archive_hash:
        raise SystemExit("fixed archive digest differs")
    if dest.parent.resolve(strict=True) != dest.parent or dest.exists() or dest.is_symlink():
        raise SystemExit("release tool destination is not fresh and canonical")
    with tarfile.open(archive, "r:gz") as tar:
        matched = [item for item in tar if item.name == member]
        if len(matched) != 1 or not matched[0].isfile() or not 0 < matched[0].size <= 256 * 1024 * 1024:
            raise SystemExit("fixed regular archive member absent")
        with tar.extractfile(matched[0]) as src, dest.open("xb") as out:
            shutil.copyfileobj(src, out)
    if digest(dest) != expected:
        raise SystemExit("release tool bytes differ")
    os.chmod(dest, 0o700)

if __name__ == "__main__":
    main()
