import { mkdirSync, mkdtempDisposableSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { OperationLog, SystemDeletion, VaultFiles, VaultIndex } from "@huhu/vault";
import { KnowledgeCatalog } from "../../src/engine/knowledge/catalog.js";
import { NotesService } from "../../src/engine/service.js";

const rootPrefix = () => path.join(tmpdir(), "huhu-knowledge-");

// A timed-out test can still be committing its final receipt when afterEach runs.
// Use a local "using" binding to clean up as the async test body unwinds.
export const createKnowledgeRoot = () => mkdtempDisposableSync(rootPrefix());

export function knowledgeFixture(root = mkdtempSync(rootPrefix()), readOnly = false) {
  const stateDir = path.join(root, ".huhu");
  mkdirSync(stateDir, { recursive: true });
  const files = new VaultFiles(root, undefined, readOnly);
  const ops = new OperationLog(files, path.join(stateDir, "operations"));
  const index = new VaultIndex(root);
  const notes = new NotesService({
    files,
    stateDir,
    ops,
    index,
    deletion: new SystemDeletion(files, async () => false),
    now: () => new Date(),
    zone: () => "UTC",
  });
  const catalog = new KnowledgeCatalog(files, ops, notes);
  function put(relative: string, data: string | Buffer) {
    const absolute = path.join(root, relative);
    mkdirSync(path.dirname(absolute), { recursive: true });
    writeFileSync(absolute, data);
  }
  return { root, stateDir, files, ops, index, notes, catalog, put };
}
