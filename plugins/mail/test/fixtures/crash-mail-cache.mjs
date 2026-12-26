import { assertSyntheticCrashRoot, holdCrashBoundary } from "../../../../tests/fixtures/owned-crash.ts";
import { Vault } from "@huhu/vault";
import { readOverridePath, readOverrides } from "../../src/engine/read-overrides.ts";
import { identifiers, mail } from "./cache-crash-fixture.ts";

const [root, accountId, draftId, phase] = process.argv.slice(2);
if (!root || !accountId || !draftId || (phase !== "marks" && phase !== "cleared"))
  throw new Error("invalid synthetic mail crash arguments");
assertSyntheticCrashRoot(root);
const vault = await Vault.open(root);
const files = vault.files;
const names = identifiers(accountId, draftId);
const invoke = mail(files);
const usage = await invoke("mail.cache.usage");
if (typeof usage !== "object" || usage === null || !("files" in usage) || usage.files !== 1)
  throw new Error("actual original cache entry not found");
const marked = () => readOverrides(files, accountId).ids.has(names.localMessageId);
const mark = () => {
  holdCrashBoundary(root, `mail-${phase}-actual-cache-boundary`);
};
if (phase === "marks") {
  const write = files.write.bind(files);
  files.write = async (...args) => {
    const result = await write(...args);
    if (args[0] === readOverridePath(accountId)) {
      if (!marked() || !files.exists(names.cache))
        throw new Error("ordinary read mark was not saved before actual cache removal");
      mark();
    }
    return result;
  };
}
await invoke("mail.cache.clear");
if (phase === "cleared") {
  if (!marked() || files.exists(names.cache)) throw new Error("actual cache clear did not settle");
  mark();
}
throw new Error("did not exit at selected actual mail cache boundary");
