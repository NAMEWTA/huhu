import fs, {
  type BigIntStats,
  closeSync,
  existsSync,
  fstatSync,
  lstatSync,
  openSync,
  readFileSync,
  statSync,
} from "node:fs";
import { readSnapshotBytes, sameFileSnapshot } from "./identity.js";
import type { VaultFiles } from "./write.js";

export type FileRead = { bytes: Buffer; version: string };
export type SingleFileRead = { expected: BigIntStats; changed: () => Error };

/** A caller that has checked every segment can bind that observation to
 * the opened file. The physical root and target are still resolved afresh.
 * Read at most one byte past the observed length, including on growth. */
function readObservedFile(absolute: string, { expected, changed }: SingleFileRead) {
  const fd = openSync(
    absolute,
    fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0) | (fs.constants.O_NONBLOCK ?? 0),
  );
  try {
    const verify = () => {
      const actual = fstatSync(fd, { bigint: true });
      if (!actual.isFile() || actual.nlink !== 1n || !sameFileSnapshot(actual, expected)) throw changed();
    };
    verify();
    const bytes = readSnapshotBytes(fd, expected.size);
    verify();
    const current = lstatSync(absolute, { bigint: true });
    if (
      !current.isFile() ||
      current.nlink !== 1n ||
      !sameFileSnapshot(current, expected) ||
      BigInt(bytes.length) !== expected.size
    )
      throw changed();
    return bytes;
  } finally {
    closeSync(fd);
  }
}

export function readVaultBytes(files: VaultFiles, rel: string, observation?: SingleFileRead) {
  const revision = files.readOnlyRoot?.revision;
  try {
    const p = files.abs(rel, "read");
    if (!observation && (!existsSync(p) || !statSync(p).isFile())) return null;
    files.readOnlyRoot?.assertCurrent(revision);
    return observation ? readObservedFile(p, observation) : readFileSync(p);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException | null)?.code;
    if (observation && (code === "ENOENT" || code === "ENOTDIR" || code === "ELOOP")) throw observation.changed();
    throw error;
  } finally {
    files.readOnlyRoot?.assertCurrent(revision);
  }
}
