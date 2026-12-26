import { lstatSync, mkdtempSync, readdirSync, realpathSync, rmdirSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { filesystemIdentity } from "@huhu/vault";

const transient = new Set(["EPERM", "EACCES", "EBUSY", "ENOTEMPTY", "EMFILE", "ENFILE"]);
const changed = () => new Error("显式资料快照临时目录已变化，已停止清理");

// Empty-template bare repository. No worktree, tracking refs or local branch
// updates. Fetch may leave a shallow boundary and packed instead of loose objects.
const folders = new Set(["refs", "refs/heads", "refs/tags", "objects", "objects/info", "objects/pack"]);
const files = new Set(["empty-config", "HEAD", "config", "index", "shallow"]);
function ownedFile(relative: string) {
  return (
    files.has(relative) ||
    /^objects\/[a-f0-9]{2}\/(?:[a-f0-9]{38}|[a-f0-9]{62})$/u.test(relative) ||
    /^objects\/pack\/pack-(?:[a-f0-9]{40}|[a-f0-9]{64})\.(?:pack|idx|rev|bitmap)$/u.test(relative)
  );
}

interface Entry {
  absolute: string;
  relative: string;
  directory: boolean;
  identity: string;
  parent?: Entry;
}

function identify(absolute: string, directory: boolean) {
  const stat = lstatSync(absolute, { bigint: true });
  const id = filesystemIdentity(stat);
  if (!id || (directory ? !stat.isDirectory() : !stat.isFile() || stat.nlink !== 1n)) throw changed();
  return id;
}

function assertCurrent(entry: Entry) {
  if (entry.parent) assertCurrent(entry.parent);
  if (identify(entry.absolute, entry.directory) !== entry.identity) throw changed();
}

export function createScopeDirectory() {
  const root = mkdtempSync(path.join(realpathSync.native(tmpdir()), "huhu-explicit-scope-"));
  const original: Entry = { absolute: root, relative: "", directory: true, identity: identify(root, true) };

  async function cleanup() {
    let retries = 0;
    async function attempt<T>(action: () => T): Promise<T> {
      for (;;) {
        try {
          return action();
        } catch (error) {
          if (retries >= 3 || !transient.has((error as NodeJS.ErrnoException).code ?? "")) throw error;
          await delay(100 * ++retries);
        }
      }
    }

    // Take one inventory before deletion. A later ENOTEMPTY must never cause
    // newly arrived files to be adopted as our own on the next attempt.
    const pending = [original];
    let cursor = 0;
    await attempt(() => {
      while (cursor < pending.length) {
        const parent = pending[cursor]!;
        if (parent.directory) {
          assertCurrent(parent);
          const children = readdirSync(parent.absolute).map((name) => {
            const relative = parent.relative ? parent.relative + "/" + name : name;
            const directory = folders.has(relative) || /^objects\/[a-f0-9]{2}$/u.test(relative);
            if (!directory && !ownedFile(relative)) throw changed();
            const absolute = path.join(parent.absolute, name);
            return { absolute, relative, directory, identity: identify(absolute, directory), parent };
          });
          for (const child of children) pending.push(child);
        }
        cursor++;
      }
    });
    await attempt(() => {
      while (pending.length) {
        const entry = pending.at(-1)!;
        assertCurrent(entry);
        // Use native leaf unlink for read-only Git objects. Never chmod a
        // path or recurse through a replacement during a Windows sharing error.
        if (entry.directory) rmdirSync(entry.absolute);
        else unlinkSync(entry.absolute);
        pending.pop();
      }
    });
    return retries > 0;
  }

  return { root, cleanup };
}
