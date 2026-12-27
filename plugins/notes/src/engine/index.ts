import { noteTools, notesPreviewDescriptor, StoredDraft } from "./note-descriptors.js";
import { dailyNotePath } from "../shared/daily.js";
import { archiveSegments, todayInZone, errors, isKnowledgeWikiPath, isWorkbenchCaller } from "@huhu/contracts";
import type { Context } from "@huhu/cordis";
import type { CapabilityContext, HuhuApi } from "@huhu/kernel";
import { bindCapability, systemDeletionOptions, type PreparedFilePublication } from "@huhu/kernel";
import { normalizeRelPath, OperationLog, protectedKindOf, resolveReadableAsset, versionOf } from "@huhu/vault";
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { CommentsService } from "./comments/service.js";
import { ArchivesService } from "./archives/service.js";
import { archiveCapabilityDescriptors, registerArchiveCapabilities } from "./archives/capabilities.js";
import { assertUnlinkedPath, ordinaryNotePath } from "./vault-path.js";
import { NotesService } from "./service.js";
import { NoteReferenceCreation } from "./reference-create.js";
import { authorizedDisplayEntry, visibleDisplayEntries } from "./display-external.js";
import { KnowledgeForget, type HistoryCleanup } from "./knowledge/forget.js";
import { KnowledgeCatalog } from "./knowledge/catalog.js";
import { KnowledgeIngestion } from "./knowledge/ingestion.js";
import { knowledgeIngestionDescriptors, registerKnowledgeIngestion } from "./knowledge/ingestion-capabilities.js";
import { knowledgePolicyDescriptors, registerKnowledgePolicy } from "./knowledge/policy-capabilities.js";
import { knowledgeReadDescriptors, registerKnowledgeRead } from "./knowledge/capabilities.js";
import { knowledgeSkillDescriptors, registerKnowledgeSkills } from "./knowledge/skill-capabilities.js";
import { KnowledgeSkills } from "./knowledge/skills.js";
import { deniesAdmission, knowledgeIsolated } from "./knowledge/tombstones.js";
import { KnowledgeRecall } from "./knowledge/recall.js";
import { knowledgeJobDescriptors, registerKnowledgeJobs } from "./knowledge/jobs.js";
import { knowledgeModelDescriptors, type KnowledgeModelHost } from "./knowledge/model-settings.js";
import { isWikiDraftPage } from "../shared/wiki-page-path.js";
import { registerWiki, wikiDescriptors } from "./wiki/capabilities.js";
import { WikiReader } from "./wiki/read.js";

export { NotesService } from "./service.js";
export { ArchivesService } from "./archives/service.js";
export { CommentsService } from "./comments/service.js";
export { KnowledgeCatalog } from "./knowledge/catalog.js";
export { knowledgeAccessState, knowledgeAccessResourceStep } from "./knowledge/access.js";
export { KnowledgeWriter } from "./knowledge/publication.js";
export { managedKnowledgeHistory } from "./knowledge/access.js";
export { knowledgeSyncPolicy } from "./wiki/sync-policy.js";
export { knowledgePackageSelection, prepareKnowledgeRestore } from "./knowledge/package.js";

export const notesCapabilityDescriptors = [
  ...Object.values(noteTools),
  notesPreviewDescriptor,
  ...Object.values(archiveCapabilityDescriptors),
  ...knowledgePolicyDescriptors,
  ...knowledgeReadDescriptors,
  ...knowledgeSkillDescriptors,
  ...knowledgeIngestionDescriptors,
  ...knowledgeJobDescriptors,
  ...knowledgeModelDescriptors,
  ...wikiDescriptors,
];

export interface NotesOptions {
  zone?: () => string;
  now?: () => Date;
  credentialHost?: KnowledgeModelHost;
  preview?: {
    grant(
      actor: { caller: string; subject: string },
      input: z.output<typeof notesPreviewDescriptor.input>,
    ): z.output<typeof notesPreviewDescriptor.output>;
  };
}

/** notes 插件入口：注册笔记与文件管理能力。 */
export function apply(ctx: Context, api: HuhuApi, opts: NotesOptions = {}): NotesService {
  const { files } = api.vault;
  let pendingWrite: Promise<unknown> = Promise.resolve();
  const bind: typeof bindCapability = (descriptor, handler) =>
    bindCapability(
      descriptor,
      descriptor.scope === "write"
        ? (c, input) => {
            const writing = pendingWrite.then(() => {
              c.signal.throwIfAborted();
              return handler(c, input);
            });
            pendingWrite = writing.catch(() => undefined);
            return writing;
          }
        : handler,
    );
  const now = opts.now ?? (() => new Date());
  const workbench = (c: CapabilityContext) => isWorkbenchCaller(c.caller);
  const workbenchPath = (rel: string) => {
    const path = normalizeRelPath(rel);
    if (protectedKindOf(path)) {
      if (!archiveSegments(path)?.length && !isKnowledgeWikiPath(path)) throw errors.permissionDenied(rel);
      assertUnlinkedPath(files, path);
    } else if (files.exists(path)) resolveReadableAsset(files.root, path);
    else assertUnlinkedPath(files, path);
    return path;
  };
  const writePath = (c: CapabilityContext, rel: string) =>
    workbench(c) ? workbenchPath(rel) : ordinaryNotePath(files, rel);
  const checkVersion = (c: CapabilityContext, expected: string | null | undefined, actual: string | null) => {
    if (workbench(c) && expected === undefined) return;
    if (expected === undefined) throw errors.invalidInput("必须提供当前版本");
    if (actual !== expected) throw errors.versionConflict(actual ?? "");
  };
  const noteVersion = (rel: string) => {
    const current = files.currentVersion(rel);
    if (current === null) throw errors.notFound(rel);
    return current;
  };
  const readPath = (c: CapabilityContext, rel: string) => {
    if (workbench(c)) return workbenchPath(rel);
    if (protectedKindOf(normalizeRelPath(rel))) throw errors.permissionDenied(rel);
    resolveReadableAsset(files.root, rel);
    return rel;
  };
  const draftName = (rel: string) => `note-${createHash("sha1").update(rel).digest("hex").slice(0, 16)}.json`;
  const draftFile = (name: string) => path.join(api.vault.stateDir, "drafts", name);
  const sharedDraft = (c: CapabilityContext) => workbench(c) && (!c.knowledge || c.caller === "desktop");
  const draftFor = (c: CapabilityContext, rel: string) => {
    if (sharedDraft(c)) return draftName(rel);
    const current = statSync(files.abs(rel), { bigint: true, throwIfNoEntry: false });
    if (!current?.isFile()) throw errors.notFound(rel);
    const note =
      svc.noteId(rel) ?? JSON.stringify([rel, String(current.dev), String(current.ino), String(current.birthtimeNs)]);
    return `tool-${createHash("sha256")
      .update(JSON.stringify([c.caller, c.subject, note]))
      .digest("hex")}.json`;
  };
  const readDraft = (rel: string, name = draftName(rel), relocated = false) => {
    let bytes: Buffer;
    try {
      bytes = readFileSync(draftFile(name));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
    const draft = StoredDraft.parse(JSON.parse(bytes.toString("utf8")));
    if (draft.path !== rel && !relocated) throw new Error("草稿路径与记录不一致");
    return { draft: { ...draft, path: rel }, version: versionOf(bytes) };
  };
  const ops = new OperationLog(api.vault.files, path.join(api.vault.stateDir, "operations"));
  const svc: NotesService = new NotesService({
    files: api.vault.files,
    stateDir: api.vault.stateDir,
    ops,
    index: api.vault.index,
    deletion: api.vault.deletion,
    now: opts.now ?? (() => new Date()),
    zone: opts.zone ?? (() => Intl.DateTimeFormat().resolvedOptions().timeZone),
    onMoved: (moved) => comments.moveDocuments(moved),
    draftMoveSteps: (from, to) => {
      let draft: z.infer<typeof StoredDraft> | undefined;
      try {
        draft = readDraft(from)?.draft;
      } catch {
        return [];
      }
      if (!draft) return [];
      if (existsSync(draftFile(draftName(to)))) throw errors.nameConflict(`目标路径已有草稿：${to}`);
      return [
        {
          action: "write",
          path: `.huhu/drafts/${draftName(to)}`,
          bytes: Buffer.from(JSON.stringify({ ...draft, path: to })),
        },
        { action: "delete", path: `.huhu/drafts/${draftName(from)}` },
      ];
    },
  });
  const comments = new CommentsService({
    repo: api.vault.repo,
    files: api.vault.files,
    ensureId: (rel) => svc.ensureId(rel),
    noteId: (rel) => svc.noteId(rel),
    publish: (t, p) => api.events.publish(t, p),
    now: opts.now ?? (() => new Date()),
  });
  const lifetime = new AbortController();
  ctx.effect(() => () => lifetime.abort());
  let wakeKnowledgePlans: (() => void) | undefined;
  const knowledge = new KnowledgeCatalog(files, ops, svc, now, () => wakeKnowledgePlans?.());
  api.provide("knowledgeCatalog", knowledge);
  registerKnowledgePolicy(api, knowledge.writer, async () => {
    await knowledge.reconcile();
    wakeKnowledgePlans?.();
  });
  const ingestion = new KnowledgeIngestion(api, knowledge, now, () => wakeKnowledgePlans?.());
  registerKnowledgeIngestion(api, ingestion);
  const jobs = registerKnowledgeJobs(
    api,
    knowledge,
    lifetime.signal,
    opts.credentialHost,
    ingestion,
    () => recall.memory,
  );
  wakeKnowledgePlans = jobs.wakeDirty;
  const wiki = new WikiReader(jobs.wiki.store);
  registerWiki(api, jobs.wiki, wiki, jobs.runWiki);
  const forgetter = new KnowledgeForget(
    api,
    knowledge,
    () => recall.invalidateForgotten(),
    async (selection) => {
      const service = api.service<{ purge: HistoryCleanup }>("versioningHistory");
      if (service) await service.purge(selection);
      else if (files.exists(".huhu/history")) throw errors.pluginDisabled("versioning");
    },
    lifetime.signal,
  );
  const recall = new KnowledgeRecall(
    api,
    knowledge,
    (rel) => svc.noteId(rel),
    now,
    wiki,
    forgetter,
    (rel) => svc.ensureId(rel),
  );
  recall.watch(lifetime.signal);
  registerKnowledgeRead(api, recall, forgetter);
  registerKnowledgeSkills(
    api,
    new KnowledgeSkills(
      api,
      knowledge,
      recall.memory,
      (view, content, refs) => knowledgeIsolated(view) || deniesAdmission(view, content, refs),
      now,
    ),
  );

  const knowledgeReady = knowledge.writer
    .recoverReceipt()
    .then(() => knowledge.reconcile())
    .then(() => {
      forgetter.resume();
      jobs.wakeDirty();
    })
    .catch(() => {
      knowledge.reconcileFailed = true;
    });
  const directoryHints = new Set<string>();
  let fileHints: string[][] = [];
  const preparedHints = new WeakMap<PreparedFilePublication, string[][]>();
  const collectFileHints = (groups: string[][]) => {
    const pending = fileHints.length > 0;
    fileHints.push(...groups);
    if (!pending)
      void knowledgeReady
        .then(async () => {
          const groups = fileHints;
          fileHints = [];
          if (lifetime.signal.aborted) return;
          // Reconcile examines the current authoritative files, not historical
          // event payloads. Keep both sides of ordinary direct rename hints.
          if (groups.length === 1) return knowledge.reconcile(groups[0]);
          try {
            await knowledge.reconcile([...new Set(groups.flat())]);
          } catch {
            // Preserve the original per-event failure isolation.
            for (const paths of groups) {
              if (lifetime.signal.aborted) return;
              await knowledge.reconcile(paths).catch(() => undefined);
            }
          }
        })
        .catch(() => undefined);
  };
  api.events.subscribe((event, batch) => {
    if (event.type === "knowledge.policyChanged") recall.invalidateForgotten();
    if (
      event.type === "plugin.stateChanged" &&
      event.payload &&
      "id" in event.payload &&
      event.payload.id === "automations"
    ) {
      void knowledgeReady.then(jobs.wakeDirty).catch(() => undefined);
    }
    // A page created and deleted within one batch may leave only its parent
    // directory in the native event stream. Check the managed tree once per batch.
    if (event.type === "vault.dirChanged") {
      const { path } = event.payload as { path: string };
      if (/\.md$/iu.test(path) && !files.exists(path)) {
        void knowledgeReady.then(() => knowledge.reconcile([path])).catch(() => undefined);
      } else {
        const pending = directoryHints.size > 0;
        directoryHints.add(path);
        if (!pending)
          void knowledgeReady
            .then(() => {
              const paths = [...directoryHints];
              directoryHints.clear();
              return knowledge.reconcile(paths, "documents");
            })
            .catch(() => undefined);
      }
      return;
    }
    if (event.type !== "vault.fileChanged") return;
    const { path, from } = event.payload as { path: string; from?: string };
    const group = from ? [from, path] : [path];
    if (!batch) return collectFileHints([group]);
    const pending = preparedHints.get(batch);
    if (pending) pending.push(group);
    else {
      const groups = [group];
      preparedHints.set(batch, groups);
      batch.afterPublication(() => {
        preparedHints.delete(batch);
        collectFileHints(groups);
      });
    }
  });
  const author = (caller: string) => (isWorkbenchCaller(caller) ? "我" : caller);
  const changed = (id: string | null, op: "created" | "updated" | "deleted") =>
    api.events.publish("entity.changed", { kind: "note", id: id ?? "", op });

  api.defineCapability(bind(noteTools.list, (_c, i) => svc.list(i.filter)));
  api.defineCapability(bind(noteTools.read, (c, i) => svc.read(readPath(c, i.path))));
  const preview = opts.preview;
  if (preview)
    api.defineCapability(
      bind(notesPreviewDescriptor, (c, input) => {
        if (!c.caller.startsWith("web:") || !c.subject) throw errors.permissionDenied("Web HTML 预览");
        c.assertCapabilityCurrent?.();
        return preview.grant({ caller: c.caller, subject: c.subject }, input);
      }),
    );
  api.defineCapability(
    bind(noteTools.create, async (c, i) => {
      if (i.templatePath !== undefined && !isWorkbenchCaller(c.caller))
        throw errors.permissionDenied("Vault 本地模板（仅工作台可用）");
      if (i.folder) writePath(c, i.folder);
      const r = await svc.create({
        name: i.name,
        ...(i.folder ? { folder: i.folder } : {}),
        ...(i.template ? { template: i.template } : {}),
        ...(i.templatePath !== undefined ? { templatePath: i.templatePath } : {}),
        ...(i.body !== undefined ? { body: i.body } : {}),
      });
      changed(r.id, "created");
      return r;
    }),
  );
  const referenceCreation = new NoteReferenceCreation(svc);
  api.defineCapability(
    bind(noteTools.referenceCreate, (c, i) => referenceCreation.run(c, i, (id) => changed(id, "created"))),
  );
  api.defineCapability(
    bind(noteTools.templatesList, (c) =>
      svc.templatePaths().filter((rel) => {
        if (workbench(c)) return true;
        try {
          ordinaryNotePath(files, rel);
          return statSync(resolveReadableAsset(files.root, rel)).isFile();
        } catch {
          return false;
        }
      }),
    ),
  );
  api.defineCapability(
    bind(noteTools.templatesImport, async (c, i) => {
      const rel = writePath(c, i.path);
      if (!workbench(c) && i.expectedVersion === undefined) throw errors.invalidInput("必须提供模板来源版本");
      const result = await svc.importTemplate(rel, i.expectedVersion, (destination) => writePath(c, destination));
      changed(null, "created");
      return result;
    }),
  );
  api.defineCapability(bind(noteTools.textEncoding, (c, i) => svc.inspectEncoding(readPath(c, i.path))));
  api.defineCapability(
    bind(noteTools.previewEncoding, (c, i) => svc.previewEncoding(readPath(c, i.path), i.encoding, i.expectedVersion)),
  );
  api.defineCapability(
    bind(noteTools.convertEncoding, async (c, i) => {
      writePath(c, i.path);
      const result = await svc.convertEncoding(i.path, i.encoding, i.expectedVersion);
      changed(svc.noteId(i.path), "updated");
      return result;
    }),
  );
  api.defineCapability(
    bind(noteTools.save, async (c, i) => {
      writePath(c, i.path);
      const r = await svc.save(i.path, i.text, i.expectedVersion, c.assertCapabilityCurrent);
      api
        .service<{ saved(path: string, bytes: Uint8Array): void }>("versioningHistory")
        ?.saved(i.path, Buffer.from(i.text));
      const source = r.previous.version === i.expectedVersion ? r.previous : undefined;
      await comments.refind(i.path, i.text, r.version, source).catch(() => undefined); // 批注重定位失败不应让保存失败
      // Watcher 会过滤本 Engine 的写入回声；其他工作台仍需接收已提交正文的路径通知。
      api.events.publish("vault.fileChanged", {
        path: normalizeRelPath(i.path),
        change: "modified",
        version: r.version,
        ...(workbench(c) && i.writeId && { writeId: i.writeId }),
        ...(r.noteIndex && { noteIndex: r.noteIndex }),
      });
      return { version: r.version };
    }),
  );
  api.defineCapability(
    bind(noteTools.rename, async (c, i) => {
      writePath(c, i.path);
      const r = await svc.rename(i.path, i.newName);
      changed(null, "updated");
      return r;
    }),
  );
  api.defineCapability(
    bind(noteTools.move, async (c, i) => {
      writePath(c, i.path);
      if (i.targetDir) writePath(c, i.targetDir);
      const r = await svc.move(i.path, i.targetDir);
      changed(null, "updated");
      return r;
    }),
  );
  api.defineCapability(
    bind(noteTools.duplicate, async (c, i) => {
      writePath(c, i.path);
      const r = await svc.duplicate(i.path, (child) => writePath(c, child));
      changed(r.id || null, "created");
      return r;
    }),
  );
  api.defineCapability(
    bind(noteTools.attach, async (c, i) => {
      if (!workbench(c)) {
        if (!i.notePath || i.dir) throw errors.invalidInput("附件必须属于指定笔记");
        const notePath = writePath(c, i.notePath);
        checkVersion(c, i.expectedVersion, noteVersion(notePath));
        const parent = path.posix.dirname(notePath);
        writePath(c, parent === "." ? "attachments" : `${parent}/attachments`);
        if (!z.base64().safeParse(i.dataBase64).success) throw errors.invalidInput("附件须使用 Base64 编码");
      }
      const r = await svc.attach({
        ...(i.notePath ? { notePath: i.notePath } : {}),
        ...(i.dir !== undefined ? { dir: i.dir } : {}),
        name: i.name,
        bytes: Buffer.from(i.dataBase64, "base64"),
      });
      const dir = r.path.includes("/") ? r.path.slice(0, r.path.lastIndexOf("/")) : "";
      api.events.publish("vault.dirChanged", { path: dir });
      return r;
    }),
  );
  api.defineCapability(
    bind(noteTools.delete, async (c, i) => {
      const rel = writePath(c, i.path);
      if (!workbench(c) || i.expectedVersion !== undefined) checkVersion(c, i.expectedVersion, noteVersion(rel));
      const currentId = svc.noteId(rel);
      if (!workbench(c) && currentId !== (i.noteId ?? null)) throw errors.invalidInput("笔记 ID 与当前路径不符");
      const options = systemDeletionOptions(c, noteTools.delete.name, i);
      const result = await svc.delete(rel, {
        ...options,
        beforeCommit() {
          options.beforeCommit();
          writePath(c, rel);
          if (!workbench(c) && svc.noteId(rel) !== currentId) throw errors.invalidInput("笔记 ID 与当前路径不符");
        },
      });
      if (result.status === "removed") changed(currentId, "deleted");
      return result;
    }),
  );
  const directDisplayRules = (c: CapabilityContext) => workbench(c) && !c.delegatedBy && !c.parentOperationId;
  api.defineCapability(
    bind(noteTools.hiddenGet, (c) => {
      c.signal.throwIfAborted();
      c.assertCapabilityCurrent?.();
      const prefs = svc.displayPreferences();
      if (directDisplayRules(c)) return prefs;
      return {
        kind: "literalPaths" as const,
        version: prefs.version,
        paths: visibleDisplayEntries(c, files, prefs.displayIgnore),
      };
    }),
  );
  api.defineCapability(
    bind(noteTools.hiddenSet, async (c, i) => {
      const current = () => {
        c.signal.throwIfAborted();
        c.assertCapabilityCurrent?.();
      };
      current();
      if (directDisplayRules(c)) {
        if (i.kind !== "displayRules") throw errors.invalidInput("请提交带版本的文件显示规则。");
        const next = await svc.setDisplayRules(i.displayIgnore, i.expectedVersion, current);
        changed(null, "updated");
        return next;
      }
      if (i.kind !== "literalPaths") throw errors.permissionDenied("仅可增删已授权的具体路径。");
      const verify = () => {
        current();
        for (const item of [...i.add, ...i.remove]) {
          const live = authorizedDisplayEntry(c, files, item.path);
          if (live.kind !== item.kind) throw errors.invalidInput("所选条目类型已变化，请刷新。");
        }
      };
      verify();
      const next = await svc.changeDisplayLiterals(i.add, i.remove, i.expectedVersion, verify);
      changed(null, "updated");
      // Durable external receipts never persist another rule, path list, or workbench text.
      return { kind: "literalPaths" as const, version: next.version };
    }),
  );

  api.defineCapability(
    bind(noteTools.setFavorite, async (c, i) => {
      const rel = writePath(c, i.path);
      if (!workbench(c) || i.expectedVersion !== undefined) checkVersion(c, i.expectedVersion, noteVersion(rel));
      const favorites = await svc.setFavorite(rel, i.favorite);
      changed(svc.noteId(rel), "updated");
      return { favorites };
    }),
  );
  api.defineCapability(bind(noteTools.backlinks, (_c, i) => svc.backlinks(i.path)));
  api.defineCapability(
    bind(noteTools.openDaily, async (c, i) => {
      if (!workbench(c) && i.date === undefined) throw errors.invalidInput("外部调用必须指定日报日期");
      const zone = opts.zone?.() ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
      const date = i.date ?? todayInZone(now(), zone);
      writePath(c, dailyNotePath(date));
      const r = await svc.openDaily(date);
      if (r.created) changed(null, "created");
      return r;
    }),
  );
  api.defineCapability(bind(noteTools.folders, () => svc.folders()));
  api.defineCapability(
    bind(noteTools.tags, (c) => (c.knowledge ? api.vault.index.allTags(c.knowledge.allowPath) : svc.tags())),
  );
  api.defineCapability(
    bind(noteTools.foldersCreate, async (c, i) => {
      await svc.createFolder(writePath(c, i.path));
      changed(null, "created");
      return { ok: true as const };
    }),
  );
  api.defineCapability(
    bind(noteTools.commentsList, (c, i) => comments.list(i.path === undefined ? undefined : readPath(c, i.path))),
  );
  api.defineCapability(
    bind(noteTools.commentsCreate, (c, i) =>
      comments.create({
        path: readPath(c, i.path),
        target: i.target,
        ...(i.property !== undefined ? { property: i.property } : {}),
        ...(i.start !== undefined ? { start: i.start } : {}),
        ...(i.end !== undefined ? { end: i.end } : {}),
        ...(i.quote !== undefined ? { quote: i.quote } : {}),
        ...(i.prefix !== undefined ? { prefix: i.prefix } : {}),
        ...(i.suffix !== undefined ? { suffix: i.suffix } : {}),
        expectedSourceVersion: i.expectedSourceVersion,
        text: i.text,
        author: author(c.caller),
      }),
    ),
  );
  api.defineCapability(bind(noteTools.commentsUpdate, (_c, i) => comments.update(i.id, i.text, i.expectedVersion)));
  api.defineCapability(
    bind(noteTools.commentsRelocate, (_c, i) =>
      comments.relocate(i.id, {
        start: i.start,
        end: i.end,
        quote: i.quote,
        prefix: i.prefix,
        suffix: i.suffix,
        expectedSourceVersion: i.expectedSourceVersion,
      }),
    ),
  );
  api.defineCapability(
    bind(noteTools.commentsDelete, async (_c, i) => (await comments.delete(i.id), { ok: true as const })),
  );
  // 手动保存模式下离开时保留的草稿：写在 .huhu/drafts/，不改动笔记文件（ACC-KN-04）
  api.defineCapability(
    bind(noteTools.draftGet, (c, i) => {
      const rel = writePath(c, i.path);
      const name = draftFor(c, rel);
      if (!sharedDraft(c)) {
        noteVersion(rel);
        assertUnlinkedPath(files, `.huhu/drafts/${name}`);
      }
      const saved = readDraft(rel, name, !sharedDraft(c));
      if (!saved) return null;
      const { recordId: _recordId, ...draft } = saved.draft;
      return sharedDraft(c) && !i.withVersion ? draft : { ...draft, version: saved.version };
    }),
  );
  api.defineCapability(
    bind(noteTools.draftSave, async (c, i) => {
      files.assertWritable();
      const rel = writePath(c, i.path);
      const name = draftFor(c, rel);
      const wikiDraft = sharedDraft(c) && isWikiDraftPage(rel);
      if (i.wikiBaseText !== undefined && !wikiDraft) throw errors.invalidInput("只有知识页草稿可附带发布基线");
      const data = Buffer.from(
        JSON.stringify({
          path: rel,
          text: i.text,
          baseVersion: i.baseVersion,
          wikiBaseText: i.wikiBaseText,
          savedAt: now().toISOString(),
          outcome: i.outcome,
          // 同一毫秒内内容也相同的两次保存仍是不同的恢复记录。
          ...(sharedDraft(c) ? { recordId: randomUUID() } : {}),
        }),
      );
      c.assertCapabilityCurrent?.();
      if (sharedDraft(c)) {
        // A new page may occupy a path with a parked draft. Only a session
        // holding the exact record it restored or wrote can replace that copy.
        if (wikiDraft || i.expectedDraftVersion !== undefined)
          checkVersion(c, i.expectedDraftVersion ?? null, readDraft(rel, name)?.version ?? null);
        const f = draftFile(name);
        mkdirSync(path.dirname(f), { recursive: true });
        writeFileSync(f, data);
      } else {
        checkVersion(c, i.baseVersion, noteVersion(rel));
        const destination = `.huhu/drafts/${name}`;
        assertUnlinkedPath(files, destination);
        const version = files.currentVersion(destination);
        checkVersion(c, i.expectedDraftVersion, version);
        await files.write(destination, data, {
          expectedVersion: version,
          ...(c.assertCapabilityCurrent && { beforeCommit: c.assertCapabilityCurrent }),
        });
      }
      return { ok: true as const, ...(i.withVersion ? { version: versionOf(data) } : {}) };
    }),
  );
  api.defineCapability(
    bind(noteTools.draftDiscard, (c, i) => {
      const rel = writePath(c, i.path);
      const name = draftFor(c, rel);
      if (!sharedDraft(c)) {
        files.assertWritable();
        noteVersion(rel);
        assertUnlinkedPath(files, `.huhu/drafts/${name}`);
      }
      if (!sharedDraft(c) || i.expectedVersion !== undefined) {
        checkVersion(c, i.expectedVersion, readDraft(rel, name, !sharedDraft(c))?.version ?? null);
      }
      c.assertCapabilityCurrent?.();
      rmSync(draftFile(name), { force: true });
      return { ok: true as const };
    }),
  );
  registerArchiveCapabilities(
    api,
    new ArchivesService({
      files: api.vault.files,
      ops,
      index: api.vault.index,
      notes: svc,
      publish: (t, p) => api.events.publish(t, p),
      now,
    }),
    bind,
  );
  return svc;
}
