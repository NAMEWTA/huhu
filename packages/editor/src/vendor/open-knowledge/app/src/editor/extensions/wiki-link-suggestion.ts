// Compatibility entry: external synchronous rank callers retain the exact original functions.
// The editor's live suggestion plug-ins import their individual owners instead.
export {
  fetchPages,
  fetchHeadings,
  loadWikiLinkContext,
  type FetchPagesOptions,
} from './wiki-link-data';
export {
  autocompleteBoost,
  computeFallbackAttrs,
  isSkillFolderDoc,
  parseQuery,
  type PageItem,
  type WikiLinkContext,
  type WikiLinkSuggestionItem,
} from './wiki-link-defaults';
export {
  buildAnchorItems,
  buildSuggestionItems,
  filterHeadings,
  filterPages,
} from './wiki-link-ranking';
export {
  configureWikiLinkSuggestion,
  wikiLinkMatcher,
  wikiLinkSuggestionKey,
} from './wiki-link-suggestion-plugin';
