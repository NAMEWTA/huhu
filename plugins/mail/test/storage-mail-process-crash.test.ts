import { spawnSync } from "node:child_process";
import { existsSync, mkdtempDisposableSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { Vault } from "@huhu/vault";
import { expect, test } from "vitest";
import { draftsPath } from "../src/engine/drafts.js";
import { outboxRecordPath } from "../src/engine/outbox-storage.js";
import { durableFacts, mail, seed } from "./fixtures/cache-crash-fixture.js";

// tsx is a declared dev dependency of @huhu/vault, not of this package.
const vaultRequire = createRequire(createRequire(import.meta.url).resolve("@huhu/vault"));
const loader = pathToFileURL(vaultRequire.resolve("tsx")).href;
const script = path.resolve(import.meta.dirname, "fixtures/crash-mail-cache.mjs");

test.each(["marks", "cleared"] as const)(
  "实际邮件清缓存持久 %s 后进程退出，只恢复缓存清理而保留草稿原投递与已读事实",
  async (phase) => {
    using dir = mkdtempDisposableSync(path.join(tmpdir(), "huhu-mail-process-crash-"));
    const root = dir.path;
    const initial = await Vault.open(root, { create: true });
    const data = seed(root);
    const sourceFiles = [draftsPath, outboxRecordPath(data.intent.operationId)].map((relative) =>
      path.join(root, relative),
    );
    const original = sourceFiles.map((name) => readFileSync(name));
    expect(await mail(initial.files)("mail.cache.usage")).toMatchObject({ files: 1 });
    await initial.close();
    const pid = path.join(root, ".huhu/writer.pid");
    const child = spawnSync(process.execPath, ["--import", loader, script, root, data.accountId, data.draftId, phase], {
      encoding: "utf8",
      timeout: 15_000,
    });
    expect(child.error).toBeUndefined();
    expect(child.signal).toBeNull();
    expect(child.status, child.stderr).toBe(7);
    expect(child.stdout.trim()).toBe(`mail-${phase}-actual-cache-boundary`);
    expect(existsSync(pid)).toBe(true);
    expect(existsSync(path.join(root, data.cache))).toBe(phase === "marks");
    const check = (vault: Vault) => {
      const facts = durableFacts(vault.files, data.accountId, data.draftId);
      expect(facts.draft).toMatchObject({ revision: data.revision, draft: data.draft });
      expect(facts.outbox).toEqual([data.intent]);
      expect(facts.marks).toEqual([data.localMessageId]);
      expect(sourceFiles.map((name) => readFileSync(name))).toEqual(original);
    };
    const viewer = await Vault.open(root, { readOnly: true });
    try {
      check(viewer);
      await expect(mail(viewer.files)("mail.cache.clear")).rejects.toMatchObject({ code: "READ_ONLY_VAULT" });
      expect(existsSync(path.join(root, data.cache))).toBe(phase === "marks");
    } finally {
      await viewer.close();
    }
    const recovered = await Vault.open(root);
    try {
      check(recovered);
      const invoke = mail(recovered.files);
      await expect(invoke("mail.cache.clear")).resolves.toMatchObject({ files: phase === "marks" ? 1 : 0 });
      expect(await invoke("mail.cache.usage")).toMatchObject({ files: 0 });
      expect(existsSync(path.join(root, data.cache))).toBe(false);
      check(recovered);
    } finally {
      await recovered.close();
    }
    expect(existsSync(pid)).toBe(false);
    // A subsequent actual reopen proves all three durable facts survived.
    const again = await Vault.open(root, { readOnly: true });
    try {
      check(again);
      expect(await mail(again.files)("mail.cache.usage")).toMatchObject({ files: 0 });
    } finally {
      await again.close();
    }
  },
  30_000,
);
