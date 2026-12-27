import { useEffect } from "react";
import { preloadKnowledgeLocale } from "@huhu/editor/locale-preload";
import type { Settings } from "@huhu/contracts";
import { useCapability } from "@huhu/workbench";

type KnowledgeLocale = Settings["editor"]["knowledgeLocale"];

export function knowledgeLocale(query: ReturnType<typeof useCapability<Settings>>): KnowledgeLocale | null {
  // A provisional default is not the saved choice. Do not fetch an unwanted full
  // catalog while the real engine read is still pending. A settled error keeps the documented default.
  return query.data?.editor.knowledgeLocale ?? (query.isSuccess || query.isError ? "zh-Hans" : null);
}

export function usePreloadKnowledgeLocale(known: KnowledgeLocale | null) {
  useEffect(() => {
    if (known) {
      // Speculative transfer never changes the active language. The actual surface owns failures and retries.
      void preloadKnowledgeLocale(known).catch(() => undefined);
    }
  }, [known]);
}

export function useKnowledgeEditorLocale(): KnowledgeLocale | null {
  const settings = useCapability<Settings>("settings.get", {});
  const known = knowledgeLocale(settings);
  usePreloadKnowledgeLocale(known);
  return known;
}
