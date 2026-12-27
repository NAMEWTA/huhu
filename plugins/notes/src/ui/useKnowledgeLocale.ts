import { useEffect } from "react";
import { preloadKnowledgeLocale } from "@huhu/editor/locale-preload";
import type { DocTab, Settings } from "@huhu/contracts";
import { useCapability } from "@huhu/workbench";
import type { DialogState } from "./NotesModule.js";

type KnowledgeLocale = Settings["editor"]["knowledgeLocale"];

export function useKnowledgeSettings() {
  const query = useCapability<Settings>("settings.get", {});
  // A provisional default is not the saved choice. Do not fetch an unwanted full
  // catalog while the real engine read is still pending. A settled error keeps the documented default.
  const locale = query.data?.editor.knowledgeLocale ?? (query.isSuccess || query.isError ? "zh-Hans" : null);
  return { locale, dateTime: query.data?.dateTime };
}

function usePreloadKnowledgeLocale(known: KnowledgeLocale | null) {
  useEffect(() => {
    if (known) {
      // Speculative transfer never changes the active language. The actual surface owns failures and retries.
      void preloadKnowledgeLocale(known).catch(() => undefined);
    }
  }, [known]);
}

export function useNotesCatalog(
  locale: KnowledgeLocale | null,
  needsEditor: boolean,
  tab: DocTab | null,
  dialog: DialogState,
) {
  // 文件树挂载时独立预取。读取日历文案或比较停放前后的语言无需词典。
  const needed = needsEditor || tab?.kind === "archive-record" || dialog?.kind === "new" || dialog?.kind === "daily";
  usePreloadKnowledgeLocale(needed ? locale : null);
}

export function useKnowledgeEditorLocale(): KnowledgeLocale | null {
  const { locale } = useKnowledgeSettings();
  usePreloadKnowledgeLocale(locale);
  return locale;
}
