import type { SupportedLocale } from "@inkeep/open-knowledge-core/i18n/locales";
import { useEffect, useReducer, useRef, useState, useSyncExternalStore } from "react";
import { dynamicActivate, getRequestedLocale, i18n } from "#huhu-editor-locale";

const subscribe = (notify: () => void) => i18n.on("change", notify);
const activeLocale = () => i18n.locale || null;

/** A mounted document keeps its complete old language while switching. Its first
 * real contents never render against an empty catalog. Independent siblings use
 * the same winning language and failed downloads can be retried in place. */
export function useEditorLanguage(target: SupportedLocale, enabled = true) {
  const active = useSyncExternalStore(subscribe, activeLocale, activeLocale);
  const [presented, setPresented] = useState(() => enabled && active === target);
  const [attempt, retry] = useReducer((n: number) => n + 1, 0);
  const [failed, setFailed] = useState<{ target: SupportedLocale; attempt: number } | null>(null);
  const started = useRef<SupportedLocale | null>(null);
  const ready =
    presented ||
    (enabled &&
      (active === target || (active !== null && started.current === target && active === getRequestedLocale())));
  useEffect(() => {
    if (ready && !presented) setPresented(true);
  }, [ready, presented]);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    started.current = target;
    void dynamicActivate(target).catch(() => {
      if (live && getRequestedLocale() === target) setFailed({ target, attempt });
    });
    return () => {
      live = false;
    };
  }, [attempt, enabled, target]);
  return {
    active,
    ready,
    error:
      enabled &&
      active !== target &&
      failed?.target === target &&
      failed.attempt === attempt &&
      getRequestedLocale() === target,
    retry,
  };
}
