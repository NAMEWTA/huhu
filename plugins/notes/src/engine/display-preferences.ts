import { lstatSync } from "node:fs";
import { errors } from "@huhu/contracts";
import { type OpStep, type VaultFiles } from "@huhu/vault";
import { normalizeDisplayIgnore } from "../shared/display-ignore.js";
import {
  changeDisplayIgnoreLiterals,
  relocateDisplayIgnoreLiterals,
  type DisplayLiteralEntry,
} from "../shared/display-literals.js";
import { assertUnlinkedPath } from "./vault-path.js";

type Snapshot = { displayIgnore: string; diskVersion: string | null; version: string };
const missing = "missing";
const unreadable = () => errors.invalidInput("无法读取此知识库的文件显示偏好；未修改已存数据。");
function normalized(text: string) {
  try {
    return normalizeDisplayIgnore(text);
  } catch (error) {
    throw errors.invalidInput(error instanceof Error ? error.message : "显示规则无效。");
  }
}
function encode(text: string): Buffer {
  return Buffer.from(JSON.stringify({ displayIgnore: text }, null, 2));
}

/** One per-Vault owner; failure is never an empty editable version. Existing files use the actual bytes' version. */
export class NotesDisplayPreferences {
  constructor(
    private readonly files: VaultFiles,
    private readonly rel: string,
  ) {}

  private source(): Snapshot {
    assertUnlinkedPath(this.files, this.rel);
    const exists = lstatSync(this.files.abs(this.rel), { throwIfNoEntry: false });
    if (!exists) return { displayIgnore: "", diskVersion: null, version: missing };
    if (!exists.isFile()) throw unreadable();
    const data = this.files.read(this.rel);
    if (!data) throw unreadable();
    let obj: unknown;
    try {
      obj = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(data.bytes));
    } catch {
      throw unreadable();
    }
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) throw unreadable();
    // An obsolete document has no rules in the current model. Never read/migrate its array or replace it on access.
    const record = obj as Record<string, unknown>;
    let text = "";
    if (Object.hasOwn(record, "displayIgnore")) {
      if (typeof record.displayIgnore !== "string") throw unreadable();
      text = normalized(record.displayIgnore);
    } else if (!Object.hasOwn(record, "hiddenPaths")) throw unreadable();
    return { displayIgnore: text, diskVersion: data.version, version: data.version };
  }
  get() {
    const current = this.source();
    return { kind: "displayRules" as const, displayIgnore: current.displayIgnore, version: current.version };
  }
  private async update(
    expected: string,
    edit: (current: string) => string,
    beforeCommit: () => void,
    skipNoChange = false,
  ) {
    this.files.assertWritable();
    return this.files.withCommit([this.rel], async (write) => {
      beforeCommit();
      const current = this.source();
      if (expected !== current.version) throw errors.versionConflict(current.version);
      const text = normalized(edit(current.displayIgnore));
      if (skipNoChange && text === current.displayIgnore) {
        beforeCommit();
        return { kind: "displayRules" as const, displayIgnore: text, version: current.version };
      }
      // Even an identical explicit save must validate again; do not silently convert absent/old backing on read.
      const { version } = await write(this.rel, encode(text), {
        expectedVersion: current.diskVersion,
        beforeCommit: () => {
          beforeCommit();
          assertUnlinkedPath(this.files, this.rel);
        },
      });
      return { kind: "displayRules" as const, displayIgnore: text, version };
    });
  }
  replace(text: string, expected: string, beforeCommit: () => void) {
    // The guarded writer validates both the observed version and the proposed text.
    // Keep input errors on the same rejected Promise as ordinary write conflicts.
    return this.update(expected, () => text, beforeCommit);
  }
  change(
    add: readonly DisplayLiteralEntry[],
    remove: readonly DisplayLiteralEntry[],
    expected: string,
    beforeCommit: () => void,
  ) {
    return this.update(expected, (text) => changeDisplayIgnoreLiterals(text, add, remove), beforeCommit, true);
  }
  moveStep(from: string, to: string, isDir: boolean): OpStep | null {
    const cur = this.source();
    const next = relocateDisplayIgnoreLiterals(cur.displayIgnore, from, to, isDir);
    if (next === cur.displayIgnore) return null;
    return { action: "write", path: this.rel, bytes: encode(next), expectedVersion: cur.diskVersion };
  }
}
