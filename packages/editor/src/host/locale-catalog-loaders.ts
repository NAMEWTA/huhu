import type { SupportedLocale } from "@inkeep/open-knowledge-core/i18n/locales";
import type { Messages } from "@lingui/core";

type Published = "en" | "zh-Hans";
const loaders = {
  en: () => import("../vendor/open-knowledge/app/src/locales/en/messages.po"),
  // Lingui's native ?lingui entry compiles the exact same PO. Unlike the legacy,
  // synchronous fallback keyspace it has no runtime dependency on English values.
  "zh-Hans": () => import("../vendor/open-knowledge/app/src/locales/zh-Hans/messages.po?lingui"),
};
const pending = new Map<Published, Promise<Messages>>();
export function editorCatalog(locale: SupportedLocale): Promise<Messages> {
  const published = locale === "zh-Hans" ? "zh-Hans" : "en";
  const cached = pending.get(published);
  if (cached) return cached;
  const entry = loaders[published]().then(
    ({ messages }) => messages as Messages,
    (cause: unknown) => {
      pending.delete(published);
      throw cause;
    },
  );
  pending.set(published, entry);
  return entry;
}

/** Preload only the selected catalog. Never activate a language on behalf of a background consumer. */
export async function preloadKnowledgeLocale(locale: Published): Promise<void> {
  await editorCatalog(locale);
}
