import { useEffect } from "react";
import { preloadKnowledgeLocale } from "@huhu/editor/locale-preload";
import type { Settings } from "@huhu/contracts";
import { useCapability } from "@huhu/workbench";

export function useKnowledgeEditorLocale(): Settings["editor"]["knowledgeLocale"] | null {
  const query = useCapability<Settings>("settings.get", {});
  // A provisional default is not the saved choice. Do not fetch an unwanted full
  // catalog while the real engine read is still pending. A settled error keeps the documented default.
  const known = query.data?.editor.knowledgeLocale ?? (query.isSuccess || query.isError ? "zh-Hans" : null);
  useEffect(() => {
    if (known) {
      // Speculative transfer never changes the active language. The actual surface owns failures and retries.
      void preloadKnowledgeLocale(known).catch(() => undefined);
    }
  }, [known]);
  return known;
}

export function useKnowledgeLocale(): Settings["editor"]["knowledgeLocale"] {
  return useKnowledgeEditorLocale() ?? "zh-Hans";
}
