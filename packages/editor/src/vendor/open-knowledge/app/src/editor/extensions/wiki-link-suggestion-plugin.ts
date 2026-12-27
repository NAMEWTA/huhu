import { getHostWikiPages, subscribeHostWikiReferenceScope } from '@/lib/host-features';
import { editorFetch } from '@/lib/ok-fetch';
import type { Editor } from '@tiptap/core';
import type { ResolvedPos } from '@tiptap/pm/model';
import { PluginKey } from '@tiptap/pm/state';
import { ReactRenderer } from '@tiptap/react';
import Suggestion, { type SuggestionKeyDownProps, type SuggestionProps } from '@tiptap/suggestion';
import { WikiLinkSuggestionMenu } from '../wiki-link-suggestion/WikiLinkSuggestionMenu';
import { getEditorDocName } from './doc-context';
import { suggestionAllow } from './suggestion-allow';
import {
  createSuggestionPopup,
  destroySuggestionPopup,
  type SuggestionPositionState,
} from './suggestion-floating-ui';
import { fetchHeadings, fetchPages, loadWikiLinkContext } from './wiki-link-data';
import {
  computeFallbackAttrs,
  MAX_ITEMS,
  parseQuery,
  type WikiLinkSuggestionItem,
} from './wiki-link-defaults';
import { buildUnresolvedWikiLinkAttrs } from './wiki-link-helpers';
import { createWikiLinkItems } from './wiki-link-items';

export const wikiLinkSuggestionKey = new PluginKey('wikiLinkSuggestion');

export function wikiLinkMatcher(config: {
  $position: ResolvedPos;
}): { range: { from: number; to: number }; query: string; text: string } | null {
  const { $position } = config;
  const textBefore = $position.parent.textBetween(0, $position.parentOffset, undefined, '\ufffc');
  const match = textBefore.match(/\[\[([^\]]*)$/);
  if (!match) return null;

  const query = match[1];
  const blockStart = $position.start();
  const triggerPos = blockStart + textBefore.lastIndexOf('[[');

  return {
    range: { from: triggerPos, to: $position.pos },
    query,
    text: match[0],
  };
}

export function configureWikiLinkSuggestion(editor: Editor) {
  function requestFor(signal: AbortSignal): typeof fetch {
    const transport = editorFetch(editor);
    return (input, init) => transport(input, { ...init, signal });
  }

  const catalog = createWikiLinkItems({
    pages: (signal) => fetchPages({}, requestFor(signal)),
    context: (signal) => loadWikiLinkContext(getEditorDocName(editor), requestFor(signal)),
    headings: (target, signal) => fetchHeadings(target, requestFor(signal)),
  });

  return Suggestion<WikiLinkSuggestionItem>({
    editor,
    pluginKey: wikiLinkSuggestionKey,
    char: '[[',
    allowedPrefixes: null,
    findSuggestionMatch: wikiLinkMatcher,
    allow: (props) => getHostWikiPages(editor) !== null && suggestionAllow(props),

    items: ({ query }) => catalog.getItems(query),

    command: ({ editor, range, props: item }) => {
      try {
        let attrs: { target: string; alias: string | null; anchor: string | null } | null = null;

        if (item.kind === 'page') {
          attrs = { target: item.docName, alias: null, anchor: null };
        } else if (item.kind === 'asset') {
          attrs = { target: item.target, alias: item.title, anchor: null };
        } else if (item.kind === 'anchor') {
          attrs = { target: item.docName, alias: null, anchor: item.slug };
        } else if (item.kind === 'create') {
          attrs = buildUnresolvedWikiLinkAttrs(item.title);
        }

        if (!attrs) return;

        editor.chain().focus().deleteRange(range).insertContent({ type: 'wikiLink', attrs }).run();
      } catch (err) {
        console.error('[wiki-link-suggestion] command failed', { item, range }, err);
      }
    },

    render: () => {
      let renderer: ReactRenderer<typeof WikiLinkSuggestionMenu> | null = null;
      let currentProps: SuggestionProps<WikiLinkSuggestionItem> | null = null;
      let selectedIndex = 0;
      const posState: SuggestionPositionState = { popup: null, stopAutoUpdate: null };

      let doPosition: (() => void) | null = null;
      let reveal: (() => void) | null = null;

      let lastPublished: WikiLinkSuggestionItem[] | null = null;
      let unsubscribe: (() => void) | null = null;

      const onSelect = (item: WikiLinkSuggestionItem) => {
        if (currentProps?.items.includes(item)) currentProps.command(item);
      };

      function computeMenuProps(
        props: SuggestionProps<WikiLinkSuggestionItem>,
        loadingOverride: boolean | null,
        onSelectCb: (item: WikiLinkSuggestionItem) => void,
      ) {
        const { mode, pageTarget, anchorQuery } = parseQuery(props.query ?? '');
        const state = catalog.status(props.query ?? '');
        const loading = loadingOverride ?? state.loading;
        const items = props.items ?? [];
        const onlyCreateFallback = items.length === 1 && items[0]?.kind === 'create';
        return {
          items,
          query: props.query ?? '',
          selectedIndex,
          onSelect: onSelectCb,
          loading,
          error: state.error,
          mode,
          pageTarget,
          anchorQuery,
          hasMore: !onlyCreateFallback && items.length >= MAX_ITEMS,
        };
      }

      const rerender = (loadingOverride: boolean | null) => {
        if (!renderer || !currentProps) return;
        renderer.updateProps(computeMenuProps(currentProps, loadingOverride, onSelect));
      };

      function present(props: SuggestionProps<WikiLinkSuggestionItem>) {
        if (
          !renderer ||
          props !== currentProps ||
          !catalog.accepts(props.items) ||
          props.items === lastPublished
        )
          return;
        const first = lastPublished === null;
        lastPublished = props.items;
        selectedIndex = Math.min(selectedIndex, Math.max(0, props.items.length - 1));
        rerender(null);
        if (first) reveal?.();
        else doPosition?.();
      }

      const fallbackInsert = () => {
        if (!currentProps) return;
        const { editor, range } = currentProps;
        const attrs = computeFallbackAttrs(currentProps.query ?? '');
        if (!attrs) return;

        try {
          editor
            .chain()
            .focus()
            .deleteRange(range)
            .insertContent({ type: 'wikiLink', attrs })
            .run();
        } catch (err) {
          console.error('[wiki-link-suggestion] fallback insert error:', err);
        }
      };

      function close() {
        if (!currentProps) return;
        unsubscribe?.();
        unsubscribe = null;
        destroySuggestionPopup(posState);
        doPosition = null;
        reveal = null;
        renderer?.destroy();
        renderer = null;
        currentProps = null;
        selectedIndex = 0;
        lastPublished = null;
        catalog.reset();
      }

      function start(props: SuggestionProps<WikiLinkSuggestionItem>) {
        if (currentProps) close();
        currentProps = props;
        const transport = editorFetch(editor);
        unsubscribe = subscribeHostWikiReferenceScope(editor, () => {
          // A page snapshot can refresh without replacing this editor's transport.
          if (editorFetch(editor) !== transport) close();
        });

        const result = createSuggestionPopup(() => currentProps, 'wiki-link-suggestion', {
          clipToEditorPane: true,
        });
        posState.popup = result.popup;
        doPosition = result.doPosition;
        reveal = result.reveal;

        renderer = new ReactRenderer(WikiLinkSuggestionMenu, {
          props: computeMenuProps(props, true, onSelect),
          editor: props.editor,
        });
        result.popup.appendChild(renderer.element);
        posState.stopAutoUpdate = result.startAutoUpdate();
      }

      return {
        onBeforeStart: start,

        onBeforeUpdate(props: SuggestionProps<WikiLinkSuggestionItem>) {
          // A host change clears the menu without dismissing the user's [[ range.
          if (!currentProps) return start(props);
          const prior = currentProps;
          currentProps = props;
          if (parseQuery(prior.query ?? '').mode !== parseQuery(props.query ?? '').mode)
            selectedIndex = 0;
          rerender(true);
        },

        onStart: present,
        onUpdate: present,

        onKeyDown({ event }: SuggestionKeyDownProps) {
          if (!currentProps) return false;
          const items = currentProps.items;

          if (event.key === 'ArrowDown') {
            if (items.length === 0) return false;
            selectedIndex = (selectedIndex + 1) % items.length;
            rerender(null);
            return true;
          }
          if (event.key === 'ArrowUp') {
            if (items.length === 0) return false;
            selectedIndex = (selectedIndex - 1 + items.length) % items.length;
            rerender(null);
            return true;
          }
          if (event.key === 'Enter' || event.key === 'Tab') {
            const item = items[selectedIndex];
            if (item) {
              currentProps.command(item);
            } else {
              fallbackInsert();
            }
            return true;
          }
          if (event.key === 'Escape') {
            return false;
          }
          return false;
        },

        onExit: close,
      };
    },
  });
}
