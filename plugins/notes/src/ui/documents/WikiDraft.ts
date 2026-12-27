import { managedKnowledgePropertyKeys, WikiFrontmatterSchema } from "@huhu/contracts";
import { GeneratedEnd, GeneratedStart, generatedBlocks } from "../../shared/wiki.js";
import { parseFrontmatter, patchFrontmatter, replaceBody } from "@huhu/vault/frontmatter";

function properties(text: string | null) {
  if (!text) return;
  try {
    const { data, errors } = parseFrontmatter(text);
    if (errors.length) return;
    const page = WikiFrontmatterSchema.safeParse(data);
    if (page.success && page.data.huhu.id === page.data.wiki.pageId) return page.data;
  } catch {
    // Invalid YAML cannot establish the identity of a moved page.
  }
}

/** Loaded only for generated Wiki documents, after the owner has started an exact file read. */
export class WikiDraft {
  pending: { seq: number; version: string | undefined; release(): void } | undefined;

  check(seq: number, version: string | undefined, hold: () => () => void) {
    this.pending = { seq, version: version ?? this.pending?.version, release: this.pending?.release ?? hold() };
  }

  finish() {
    const pending = this.pending;
    this.pending = undefined;
    pending?.release();
  }

  isHome(baseline: string | null) {
    return properties(baseline)?.wiki.category === "index";
  }

  samePage(baseline: string | null, current: string) {
    if (baseline === current) return true;
    const before = properties(baseline);
    return !before || properties(current)?.huhu.id === before.huhu.id;
  }

  async confirmDraft(baseline: string | null, read: () => Promise<{ text: string }>) {
    const id = properties(baseline)?.huhu.id;
    if (id && properties((await read()).text)?.huhu.id !== id)
      throw new Error("原路径已替换为另一篇知识页，草稿仍保留在会话中");
  }

  /** An explicit choice keeps the author's text, title, aliases and tags.
   * Only the engine may replace generated properties. Keep them at the revision being saved against.
   */
  reconcile(baseline: string | null, draft: string, current: string, action: "merge" | "keepMine"): string {
    const old = properties(baseline);
    if (!old) return draft;
    const latest = properties(current);
    if (!latest || old.huhu.id !== latest.huhu.id) throw new Error("原路径已替换为另一篇知识页");
    if (action === "merge") return draft;
    const mine = properties(draft);
    const changes: Record<string, unknown> = {};
    const local: Record<string, unknown> = mine ?? {};
    const prior: Record<string, unknown> = old;
    const published: Record<string, unknown> = latest;
    for (const key of managedKnowledgePropertyKeys(old)) {
      if (!mine || JSON.stringify(local[key]) !== JSON.stringify(prior[key]))
        throw new Error("草稿中的受管属性有改动，请先检查差异");
      changes[key] = published[key];
    }
    const patched = patchFrontmatter(draft, changes);
    const original = generatedBlocks(baseline!);
    const authored = generatedBlocks(draft);
    const fresh = generatedBlocks(current);
    // Compiler output the author never edited must follow the new references.
    // An explicit edit of the generated section stays a manual override.
    if (
      !original ||
      !authored ||
      !fresh ||
      authored.generated !== original.generated ||
      original.generated === fresh.generated
    )
      return patched;
    return replaceBody(
      patched,
      authored.before + GeneratedStart + "\n" + fresh.generated + "\n" + GeneratedEnd + authored.after,
    );
  }
}
