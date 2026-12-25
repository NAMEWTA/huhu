import type { SupportedLocale } from "@inkeep/open-knowledge-core/i18n/locales";
import { i18n } from "@lingui/core";
import { editorCatalog } from "./locale-catalog-loaders";

export { i18n };
const installed = new Set<SupportedLocale>();
let requested: SupportedLocale = "zh-Hans";

export function getRequestedLocale(): SupportedLocale {
  return requested;
}
export async function dynamicActivate(locale: SupportedLocale): Promise<void> {
  requested = locale;
  if (!installed.has(locale)) {
    const messages = await editorCatalog(locale);
    if (!installed.has(locale)) {
      i18n.load(locale, messages);
      installed.add(locale);
    }
  }
  if (requested === locale && i18n.locale !== locale) i18n.activate(locale);
}
