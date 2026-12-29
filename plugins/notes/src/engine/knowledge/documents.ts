import { lstatSync, readdirSync } from "node:fs";
import path from "node:path/posix";
import { isDeepStrictEqual } from "node:util";
import {
  isKnowledgeWikiPath,
  KnowledgeAccessResource,
  KnowledgeId,
  KnowledgeScope,
  KnowledgeRef,
  KINDS,
  MemoryFrontmatterSchema,
  WikiFrontmatterSchema,
  errors,
} from "@huhu/contracts";
import type { CapabilityContext } from "@huhu/kernel";
import {
  normalizeRelPath,
  parseFrontmatter,
  parseWikiLinks,
  protectedKindOf,
  stripCode,
  versionOf,
  type VaultFiles,
} from "@huhu/vault";
import { generatedBlocks } from "../../shared/wiki.js";
import { assertUnlinkedPath } from "../vault-path.js";
import { safeEvidenceText } from "./evidence-filter.js";
import { hashKnowledgeBytes, knowledgeSourceTags } from "./normalize-source.js";
import { KNOWLEDGE_DIR, type KnowledgeSnapshot, type KnowledgeWriter } from "./publication.js";
import { markdownHeadings, readMarkdownSection } from "./read-section.js";
import { deniesAdmission, knowledgeIsolated, tombstones } from "./tombstones.js";

const resources = KNOWLEDGE_DIR + "/governance/resources/";
const decode = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const missing = () => errors.notFound("资料不存在或不可访问");

export function collectionId(vaultId: string, scope: KnowledgeScope) {
  const fields = Object.entries(KnowledgeScope.parse(scope))
    .filter(([, value]) => value !== undefined)
    .sort(([a], [b]) => a.localeCompare(b));
  return "wiki-" + hashKnowledgeBytes(JSON.stringify([vaultId, fields])).slice(0, 24);
}

export function documentResource(view: KnowledgeSnapshot, id: string) {
  if (!KnowledgeId.safeParse(id).success) throw missing();
  const row = view.read(resources + id + ".json");
  return row && KnowledgeAccessResource.parse(JSON.parse(row.bytes.toString("utf8")));
}

export function documentFields(text: string) {
  const { doc, data } = parseFrontmatter(text);
  const aliases = Array.isArray(data.aliases) ? data.aliases : [data.aliases];
  const links = parseWikiLinks(doc.body).map((link) => link.alias ?? link.target);
  for (const match of stripCode(doc.body).matchAll(/\[([^\]\n]+)\]\([^)]+\)/gu)) links.push(match[1]!);
  return {
    title: String(data.title ?? ""),
    aliases: aliases.filter((value): value is string => typeof value === "string"),
    tags: knowledgeSourceTags(text),
    headings: markdownHeadings(text),
    body: doc.body,
    links,
  };
}

/** Only compiler-produced lines can attach original quotes to a Wiki section. */
export function evidenceLines(text: string, refs: KnowledgeRef[]) {
  const blocks = generatedBlocks(text);
  if (!blocks?.generated) return [];
  const { generated } = blocks;
  const body = parseFrontmatter(text).doc.body;
  let start = body.indexOf(generated, blocks.before.length);
  const allowed = new Set(refs);
  return generated.split("\n").flatMap((line) => {
    const end = start + line.length;
    const sourceRefs = [...line.matchAll(/\[原句\]\(([^)]+)\)/gu)].flatMap((match) => {
      const ref = KnowledgeRef.safeParse(match[1]);
      return ref.success && allowed.has(ref.data) ? [ref.data] : [];
    });
    const result = sourceRefs.length ? [{ start, end, sourceRefs }] : [];
    start = end + 1;
    return result;
  });
}

function checkLinks(files: VaultFiles, relative: string, body: string) {
  const links = parseWikiLinks(body).map(({ target }) => target);
  for (const match of stripCode(body).matchAll(/\[[^\]\n]*\]\(\s*<?([^\s)>]+)/gu)) {
    const target = match[1]!;
    if (/^(?:https?:\/\/|mailto:|#)/iu.test(target)) continue;
    if (KnowledgeRef.safeParse(target).success) continue;
    links.push(target.split("#")[0]!);
  }
  for (const link of links) {
    const target = decodeURIComponent(link);
    if (/^[\\/]|[\\:]|(?:^|\/)\.\.(?:\/|$)/u.test(target)) throw errors.invalidInput("知识链接越界");
    // Navigation pages use Vault-relative Wiki links. Resolve these once, without
    // appending a second hidden root inside the current page's directory.
    const managedTarget = isKnowledgeWikiPath(target);
    const rel = normalizeRelPath(managedTarget ? target : path.join(path.dirname(relative), target));
    if ((protectedKindOf(rel) && !isKnowledgeWikiPath(rel)) || (protectedKindOf(target) && !managedTarget))
      throw errors.invalidInput("知识链接指向受保护目录");
    assertUnlinkedPath(files, rel);
    assertUnlinkedPath(files, target);
    if (!path.extname(target)) {
      assertUnlinkedPath(files, rel + ".md");
      assertUnlinkedPath(files, target + ".md");
    }
  }
}

export interface DocumentEdit {
  view: KnowledgeSnapshot;
  resource: KnowledgeAccessResource;
  path: string;
  text: string | null;
  missingFromScan?: (id: string) => boolean;
  expectedVersion?: string;
  beforeCommit?: (() => void) | undefined;
}

type VerifySources = (ctx: CapabilityContext, refs: KnowledgeRef[], view: KnowledgeSnapshot) => void;
type EditHandler = (input: DocumentEdit) => Promise<void>;
export type DocumentChange = Pick<KnowledgeAccessResource, "id" | "revision" | "contentHash" | "path" | "scope"> & {
  oldPath: string | null;
  deleted: boolean;
  commitSeq: number;
};

/** The publication is authoritative. File notifications only request a new byte check. */
export class KnowledgeDocuments {
  private pending: Promise<unknown> = Promise.resolve();
  private readonly handlers = new Map<string, EditHandler>();
  private verifySources?: VerifySources;
  private readonly conflicts = new Set<string>();
  private readonly subscribers = new Set<(change: DocumentChange) => void>();

  constructor(
    private readonly files: VaultFiles,
    private readonly writer: KnowledgeWriter,
    private readonly root: (view: KnowledgeSnapshot) => string | undefined,
  ) {
    writer.subscribe(({ commitSeq, paths, previous, current }) => {
      if (!this.subscribers.size) return;
      for (const rel of paths) {
        if (!rel.startsWith(resources)) continue;
        const id = path.basename(rel, ".json");
        const prior = documentResource(previous, id);
        const next = documentResource(current, id);
        if (!next || !this.handler(next)) continue;
        const change = {
          id,
          revision: next.revision,
          contentHash: next.contentHash,
          scope: next.scope,
          path: next.path,
          oldPath: prior?.path ?? null,
          deleted: next.state === "withdrawn",
          commitSeq,
        };
        for (const subscriber of this.subscribers) {
          try {
            subscriber(change);
          } catch {
            // An observer cannot prevent the other clients from invalidating their entries.
          }
        }
      }
    });
  }

  subscribe(callback: (change: DocumentChange) => void) {
    this.subscribers.add(callback);
    return () => this.subscribers.delete(callback);
  }

  register(kind: "memory" | "wiki", handler: EditHandler, verify?: VerifySources) {
    if (verify) this.verifySources = verify;
    this.handlers.set(kind === "memory" ? "mem" : "wiki", handler);
  }

  private handler(row: KnowledgeAccessResource) {
    return this.handlers.get(row.id.split("-")[0]!);
  }

  available(id: string) {
    return !this.conflicts.has(id);
  }

  *list(ctx: CapabilityContext, scope: KnowledgeScope = {}, view = this.writer.snapshot()) {
    const fields = Object.entries(scope) as [keyof KnowledgeScope, string][];
    for (const key of view.entries(resources)) {
      const resource = documentResource(view, path.basename(key, ".json"));
      if (
        !resource ||
        !this.handler(resource) ||
        !resource.purposes.includes("recall") ||
        fields.some(([key, value]) => resource.scope[key] !== value)
      )
        continue;
      try {
        yield this.read(ctx, resource.id, resource.revision, view);
      } catch {
        // An inaccessible or pending document cannot contribute to collection discovery.
      }
    }
  }

  read(ctx: CapabilityContext, id: string, revision: string, view = this.writer.snapshot(), section?: string) {
    const resource = documentResource(view, id);
    const gate = ctx.currentKnowledge?.();
    if (
      !resource ||
      resource.state !== "admitted" ||
      resource.revision !== revision ||
      !this.available(id) ||
      knowledgeIsolated(view) ||
      !gate?.allowId(id) ||
      !gate.allowPath(resource.path) ||
      !gate.allowScope(resource.scope)
    )
      throw missing();
    if (resource.wiki) {
      if (
        resource.wiki.deletionEpoch !== (view.publication?.deletionEpoch ?? 0) ||
        resource.wiki.sources.some(({ id }) => !gate.allowId(id))
      )
        throw missing();
      const meta = view.read(KNOWLEDGE_DIR + "/wiki/revisions/" + id + "/" + revision + ".json");
      if (!meta || JSON.parse(meta.bytes.toString("utf8")).override) throw missing();
    } else if (!id.startsWith("mem-") || !resource.purposes.includes("recall")) throw missing();
    const file = view.read(resource.path);
    if (
      !file ||
      hashKnowledgeBytes(file.bytes) !== resource.contentHash ||
      tombstones(view).some(
        (row) => row.entities.includes(id) && (!resource.wiki || row.deletionEpoch > resource.wiki.deletionEpoch),
      )
    )
      throw missing();
    const text = decode.decode(file.bytes);
    const data = parseFrontmatter(text).data;
    const parsed = id.startsWith("mem-")
      ? MemoryFrontmatterSchema.safeParse(data)
      : WikiFrontmatterSchema.safeParse(data);
    if (!parsed.success || parsed.data.huhu.id !== id || !safeEvidenceText(text)) throw missing();
    const kind = parsed.data.huhu.kind;
    const memory = "memory" in parsed.data ? parsed.data.memory : undefined;
    const refs = "wiki" in parsed.data ? (parsed.data.wiki.sourceRefs ?? []) : parsed.data.memory.sources;
    if (deniesAdmission(view, text, refs) || (refs.length && !this.verifySources)) throw missing();
    this.verifySources?.(ctx, refs, view);
    const fields = documentFields(text);
    const evidence = resource.wiki ? evidenceLines(text, refs) : [];
    const content = section ? readMarkdownSection(text, section) : fields.body;
    const start = fields.body.indexOf(content);
    const sourceRefs =
      section && resource.wiki
        ? [
            ...new Set(
              evidence
                .filter((line) => line.start >= start && line.end <= start + content.length)
                .flatMap((line) => line.sourceRefs),
            ),
          ]
        : refs;
    return {
      ...resource,
      ...fields,
      kind,
      evidence,
      content,
      text,
      version: file.version,
      sourceRefs,
      ...(memory && {
        condition: memory.condition,
        validFrom: memory.validFrom ?? null,
        validTo: memory.validTo ?? null,
      }),
    };
  }

  validate(relative: string, text: string, kind: "memory" | "wiki", previous?: string) {
    if (
      normalizeRelPath(relative) !== relative ||
      (protectedKindOf(relative) && !isKnowledgeWikiPath(relative)) ||
      Buffer.byteLength(text) > 10 * 1024 * 1024
    )
      throw errors.invalidInput("知识页路径或大小无效");
    assertUnlinkedPath(this.files, relative);
    const parsed = parseFrontmatter(text);
    if (parsed.errors.length || !KINDS[kind].schema.safeParse(parsed.data).success || !safeEvidenceText(text))
      throw errors.invalidInput("知识页格式或内容不安全");
    if (previous) {
      const old = parseFrontmatter(previous).data;
      const managed = (value: Record<string, unknown>) => {
        const { title: _title, aliases: _aliases, tags: _tags, ...rest } = value;
        return rest;
      };
      if (!isDeepStrictEqual(managed(old), managed(parsed.data)))
        throw errors.permissionDenied("知识页受管字段不可修改");
    }
    checkLinks(this.files, relative, parsed.doc.body);
    return parsed;
  }

  // Serialize the scan itself with memory commands. Queuing its individual writes
  // would let a pending forget invalidate the scan's snapshot for unrelated pages.
  enqueueChange<T>(task: () => Promise<T>): Promise<T> {
    const next = this.pending.then(task);
    this.pending = next.catch(() => undefined);
    return next;
  }

  save(relative: string, text: string, expectedVersion: string, beforeCommit?: () => void) {
    return this.enqueueChange(() => this.saveCurrent(relative, text, expectedVersion, beforeCommit));
  }

  private async saveCurrent(relative: string, text: string, expectedVersion: string, beforeCommit?: () => void) {
    const view = this.writer.snapshot();
    const root = this.root(view);
    if (!root || !relative.startsWith(root + "/")) return;
    const id = (parseFrontmatter(text).data.huhu as { id?: string })?.id;
    const row = id && documentResource(view, id);
    if (!row) {
      if (view.has(relative)) throw missing();
      return;
    }
    const handle = this.handler(row);
    if (
      !handle ||
      !this.available(row.id) ||
      row.path !== relative ||
      row.state !== "admitted" ||
      knowledgeIsolated(view)
    )
      throw missing();
    const current = view.read(relative);
    if (!current || current.version !== expectedVersion) throw errors.versionConflict(current?.version ?? "");
    if (!current.bytes.equals(Buffer.from(text)))
      await handle({ view, resource: row, path: relative, text, expectedVersion, beforeCommit });
    return { version: versionOf(Buffer.from(text)) };
  }

  reconcile(paths?: readonly string[]) {
    return this.enqueueChange(() => this.reconcileCurrent(paths));
  }

  private async reconcileCurrent(paths?: readonly string[]) {
    const initial = this.writer.snapshot();
    const root = this.root(initial);
    if (
      !root ||
      !this.handlers.size ||
      knowledgeIsolated(initial) ||
      (paths && !paths.some((rel) => rel === root || rel.startsWith(root + "/") || root.startsWith(rel + "/")))
    )
      return;
    const found = new Map<string, string[]>();
    const scan = (dir: string) => {
      assertUnlinkedPath(this.files, dir);
      if (!lstatSync(this.files.abs(dir), { throwIfNoEntry: false })?.isDirectory()) return;
      for (const entry of readdirSync(this.files.abs(dir), { withFileTypes: true })) {
        const rel = dir + "/" + entry.name;
        if (entry.isDirectory()) scan(rel);
        if (!entry.isFile() || !/\.md$/iu.test(entry.name)) continue;
        try {
          const file = initial.live(rel);
          if (!file) continue;
          const id = (parseFrontmatter(decode.decode(file.bytes)).data.huhu as { id?: unknown })?.id;
          if (typeof id === "string") found.set(id, [...(found.get(id) ?? []), rel]);
        } catch {
          // Invalid bytes are never a replacement for a registered document.
        }
      }
    };
    scan(root);
    const missingFromScan = (id: string) => !found.has(id);
    this.conflicts.clear();
    for (const [id, names] of found) if (names.length > 1) this.conflicts.add(id);
    let view = initial;
    for (const key of initial.entries(resources)) {
      const id = path.basename(key, ".json");
      const original = documentResource(initial, id);
      if (!original || original.state !== "admitted" || !original.path.startsWith(root + "/") || !this.available(id))
        continue;
      const handle = this.handler(original);
      if (!handle || !initial.has(original.path)) continue;
      const target = found.get(id)?.[0] ?? original.path;
      try {
        const resource = view === initial ? original : documentResource(view, id);
        if (!resource || resource.revision !== original.revision || resource.state !== "admitted") continue;
        const current = view.live(original.path);
        if (current?.sha256 === original.contentHash && target === original.path) continue;
        if (
          target !== original.path &&
          (current || path.dirname(target) !== path.dirname(original.path) || view.has(target))
        )
          throw missing();
        const file = target === original.path ? current : view.live(target);
        if (!file && target !== original.path) throw missing();
        await handle({ view, resource, path: target, text: file ? decode.decode(file.bytes) : null, missingFromScan });
        view = this.writer.snapshot();
      } catch {
        // Quarantine this identity only. A future observation retries the intact draft.
        this.conflicts.add(id);
      }
    }
  }
}
