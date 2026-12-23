import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { VaultFiles } from "../../../packages/vault/src/write.js";
import { withSafePackageSnapshot } from "../src/engine/store.js";

// Separate process and a read-only file service, like an export from a second Engine.
const files = new VaultFiles(process.argv[2]!, undefined, true);
const object = process.argv[3]!;
await withSafePackageSnapshot(files, async (required) => {
  const expected = required.get(object);
  assert.ok(expected);
  const resume = once(process, "message");
  process.send!("selected");
  await resume;
  assert.equal(
    createHash("sha256")
      .update(readFileSync(files.abs(object)))
      .digest("hex"),
    expected,
  );
});
