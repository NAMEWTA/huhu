import type { AttachmentPart } from '@inkeep/open-knowledge-core/acp/thread-protocol';
import { t } from '@lingui/core/macro';
import { type Editor, Extension, mergeAttributes, Node } from '@tiptap/core';
import Placeholder from '@tiptap/extension-placeholder';
import { history, redo, undo } from '@tiptap/pm/history';
import { keymap } from '@tiptap/pm/keymap';
import { PluginKey } from '@tiptap/pm/state';
import { ReactRenderer } from '@tiptap/react';
import Suggestion, { type SuggestionKeyDownProps, type SuggestionProps } from '@tiptap/suggestion';
import { X } from 'lucide-react';
import { fileEntryPathIconToSvgString } from '@/components/file-entry-icon';
import { normalizeDocNameInput } from '@/lib/doc-paths';
import { docNameToRelativePath } from '@/lib/workspace-paths';
import {
  clearSuggestionSelectableCount,
  createSuggestionPopup,
  destroySuggestionPopup,
  type SuggestionPositionState,
  setSuggestionSelectableCount,
} from '../extensions/suggestion-floating-ui';
import {
  allowOutsideComposition,
  createTriggerMatcher,
  MENTION_TRIGGER_CHARS,
  SUGGESTION_TRIGGER_PREFIXES,
  SuggestionCompositionEnd,
} from '../extensions/suggestion-ime';
import { fetchPages } from '../extensions/wiki-link-data';
import { defaultWikiLinkPages, type PageItem } from '../extensions/wiki-link-defaults';
import { requestWikiLinkRank, type WikiLinkRankDemand } from '../extensions/wiki-link-rank-demand';
import { lucideIconToSvgString } from '../registry/lucide-svg';
import { ComposerMentionMenu } from './ComposerMentionMenu';
import {
  ComposerCommand,
  createComposerSlashCommand,
  type SlashCommandItem,
} from './composer-slash-command';

export interface MentionItem {
  readonly docName: string;
  readonly title: string;
  readonly path: string;
  readonly kind: 'file' | 'folder';
}

const MAX_MENTION_ITEMS = 8;
const MAX_PINNED_ITEMS = 4;
const EXTENSION_NAME = 'composerMention';

export interface MentionRecency {
  readonly currentDocName: string | null;
  readonly recentPaths: readonly string[];
}

export const EMPTY_MENTION_RECENCY: MentionRecency = { currentDocName: null, recentPaths: [] };

interface MentionStorage {
  recency: MentionRecency;
}

function mentionStorage(editor: Editor): MentionStorage | undefined {
  return (editor.storage as unknown as Partial<Record<string, MentionStorage>>)[EXTENSION_NAME];
}

function getMentionRecency(editor: Editor): MentionRecency {
  return mentionStorage(editor)?.recency ?? EMPTY_MENTION_RECENCY;
}

export function setMentionRecency(editor: Editor, recency: MentionRecency): void {
  const storage = mentionStorage(editor);
  if (storage !== undefined) storage.recency = recency;
}

function rankByRecency(pages: PageItem[], recency: MentionRecency): PageItem[] {
  const current =
    recency.currentDocName === null ? null : normalizeDocNameInput(recency.currentDocName);
  const order = new Map<string, number>();
  for (const [index, path] of recency.recentPaths.entries()) order.set(path, index + 1);
  const pinned: { page: PageItem; order: number }[] = [];
  for (const page of pages) {
    if (current !== null && page.docName === current) {
      pinned.push({ page, order: 0 });
      continue;
    }
    const position = order.get(pageItemToPath(page));
    if (position !== undefined) pinned.push({ page, order: position });
  }
  pinned.sort((a, b) => a.order - b.order);
  const kept = pinned.slice(0, MAX_PINNED_ITEMS).map((entry) => entry.page);
  const keptSet = new Set(kept);
  return [
    ...kept,
    ...defaultWikiLinkPages(pages.filter((page) => !keptSet.has(page))),
  ];
}

export const composerMentionSuggestionKey = new PluginKey('composerMentionSuggestion');

export function pageItemToPath(item: PageItem): string {
  if (item.kind === 'asset') return item.docName.replace(/^\//, '');
  if (item.kind === 'folder') return item.docName;
  return docNameToRelativePath(item.docName);
}

const ComposerDoc = Node.create({ name: 'doc', topNode: true, content: 'paragraph+' });

const ComposerParagraph = Node.create({
  name: 'paragraph',
  group: 'block',
  content: 'inline*',
  parseHTML() {
    return [{ tag: 'p' }];
  },
  renderHTML() {
    return ['p', 0];
  },
});

const ComposerText = Node.create({ name: 'text', group: 'inline' });

const ComposerHardBreak = Node.create({
  name: 'hardBreak',
  group: 'inline',
  inline: true,
  selectable: false,
  parseHTML() {
    return [{ tag: 'br' }];
  },
  renderHTML() {
    return ['br'];
  },
  addKeyboardShortcuts() {
    return {
      'Shift-Enter': () => this.editor.commands.insertContent({ type: 'hardBreak' }),
    };
  },
});

const ComposerHistory = Extension.create({
  name: 'composerHistory',
  addProseMirrorPlugins() {
    return [history(), keymap({ 'Mod-z': undo, 'Mod-y': redo, 'Shift-Mod-z': redo })];
  },
});

const ComposerMention = Node.create({
  name: EXTENSION_NAME,
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      path: { default: '' },
      label: { default: '' },
      mentionKind: { default: 'file' as const },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-composer-mention]' }];
  },

  renderHTML({ node, HTMLAttributes }) {
    const label = String(node.attrs.label || node.attrs.path);
    return [
      'span',
      mergeAttributes(HTMLAttributes, {
        'data-composer-mention': String(node.attrs.path ?? ''),
        class: 'composer-mention-chip',
      }),
      `@${label}`,
    ];
  },

  renderText({ node }) {
    return `@${node.attrs.path}`;
  },

  addNodeView() {
    return ({ node, editor, getPos }) => {
      const path = String(node.attrs.path ?? '');
      const fullLabel = String(node.attrs.label || node.attrs.path);

      const dom = document.createElement('span');
      dom.className = 'composer-mention-chip group/mention';
      dom.setAttribute('data-composer-mention', path);
      dom.title = fullLabel;

      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'composer-mention-icon';
      remove.setAttribute('aria-label', t`Remove ${fullLabel} from context`);

      const fileIcon = document.createElement('span');
      fileIcon.className = 'composer-mention-glyph composer-mention-glyph-icon';
      fileIcon.setAttribute('aria-hidden', 'true');
      fileIcon.innerHTML = fileEntryPathIconToSvgString(path);
      remove.appendChild(fileIcon);

      const xIcon = document.createElement('span');
      xIcon.className = 'composer-mention-glyph composer-mention-glyph-x';
      xIcon.setAttribute('aria-hidden', 'true');
      xIcon.innerHTML = lucideIconToSvgString(X);
      remove.appendChild(xIcon);

      remove.addEventListener('mousedown', (event) => event.preventDefault());
      remove.addEventListener('click', (event) => {
        event.preventDefault();
        const pos = typeof getPos === 'function' ? getPos() : null;
        if (pos == null) return;
        editor
          .chain()
          .focus()
          .deleteRange({ from: pos, to: pos + node.nodeSize })
          .run();
      });
      dom.appendChild(remove);

      const label = document.createElement('span');
      label.className = 'composer-mention-label';
      label.textContent = fullLabel;
      dom.appendChild(label);

      return { dom };
    };
  },

  addStorage() {
    return { recency: EMPTY_MENTION_RECENCY };
  },
  addProseMirrorPlugins() {
    return [configureComposerMentionSuggestion(this.editor)];
  },
});

export function composerMentionExtensions(options?: {
  placeholder?: string;
  slashCommands?: SlashCommandItem[] | null;
}) {
  return mentionExtensions(
    options?.placeholder,
    options?.slashCommands === undefined ? undefined : createComposerSlashCommand(options.slashCommands),
  );
}

export function commentMentionExtensions(placeholder?: string) {
  return mentionExtensions(placeholder);
}

function mentionExtensions(placeholder?: string, slash?: ReturnType<typeof createComposerSlashCommand>) {
  return [
    ComposerDoc,
    ComposerParagraph,
    ComposerText,
    ComposerHardBreak,
    ComposerHistory,
    ComposerMention,
    ComposerCommand,
    SuggestionCompositionEnd,
    ...(slash ? [slash] : []),
    ...(placeholder
      ? [
          Placeholder.configure({
            placeholder,
            showOnlyWhenEditable: false,
          }),
        ]
      : []),
  ];
}

export interface MentionCorpusSnapshot {
  readonly loaded: boolean;
  readonly error: boolean;
}

export function createMentionCorpus(
  fetch: () => Promise<PageItem[]> = () => fetchPages({ includeFolders: true }),
  demand: WikiLinkRankDemand = requestWikiLinkRank,
) {
  const newCache = () => ({ pages: [] as PageItem[], loaded: false, error: false, pending: null as Promise<void> | null });
  let cache = newCache();
  let current = 0;
  let rankError = false;
  let published: MentionItem[] | null = null;

  function loadPages(owner: typeof cache) {
    if (!owner.loaded && !owner.pending) {
      owner.pending = fetch().then(
        (pages) => { owner.pages = pages; owner.loaded = true; owner.error = false; },
        (error: unknown) => {
          console.error('[composer-mention] failed to fetch pages', error);
          owner.pages = [];
          owner.error = true;
        },
      ).finally(() => { owner.pending = null; });
    }
    return owner.pending;
  }

  return {
    snapshot(): MentionCorpusSnapshot {
      return { loaded: cache.loaded, error: cache.error || rankError };
    },

    async getItems(query: string, recency: MentionRecency = EMPTY_MENTION_RECENCY): Promise<MentionItem[]> {
      const seq = ++current;
      const owner = cache;
      rankError = false;
      published = null;
      const [rank] = await Promise.all([demand(query), loadPages(owner)]);
      const ordered = !rank ? rankByRecency(owner.pages, recency) : rank.ok ? rank.ranker.filterPages(owner.pages, query) : [];
      const result = ordered.slice(0, MAX_MENTION_ITEMS).map((page) => ({
        docName: page.docName,
        title: page.title,
        path: pageItemToPath(page),
        kind: page.kind === 'folder' ? ('folder' as const) : ('file' as const),
      })).filter((item) => item.path !== '');
      if (seq === current) { published = result; rankError = !!rank && !rank.ok; }
      return result;
    },

    accepts: (items: MentionItem[]) => published === items,
    reset() {
      current++;
      cache = newCache();
      rankError = false;
      published = null;
    },
  };
}

function configureComposerMentionSuggestion(editor: Editor) {
  const corpus = createMentionCorpus();

  return Suggestion<MentionItem>({
    editor,
    pluginKey: composerMentionSuggestionKey,
    char: '@',
    allowedPrefixes: [...SUGGESTION_TRIGGER_PREFIXES],
    findSuggestionMatch: createTriggerMatcher(MENTION_TRIGGER_CHARS),
    allow: allowOutsideComposition,

    items: ({ query }) => corpus.getItems(query, getMentionRecency(editor)),

    command: ({ editor, range, props: item }) => {
      try {
        editor
          .chain()
          .focus()
          .deleteRange(range)
          .insertContent([
            {
              type: 'composerMention',
              attrs: { path: item.path, label: item.title, mentionKind: item.kind },
            },
            { type: 'text', text: ' ' },
          ])
          .run();
      } catch (err) {
        console.error('[composer-mention] insert failed', { item, range }, err);
      }
    },

    render: () => {
      let renderer: ReactRenderer<typeof ComposerMentionMenu> | null = null;
      let currentProps: SuggestionProps<MentionItem> | null = null;
      let selectedIndex = 0;
      const posState: SuggestionPositionState = { popup: null, stopAutoUpdate: null };
      let doPosition: (() => void) | null = null;
      let reveal: (() => void) | null = null;
      let publishedView: object | null = null;

      let lastPublished: MentionItem[] | null = null;

      const onSelect = (item: MentionItem) => {
        currentProps?.command(item);
      };

      const publishSelectableCount = (props: SuggestionProps<MentionItem>) => {
        publishedView = props.editor.view;
        setSuggestionSelectableCount(publishedView, (props.items ?? []).length);
      };

      const computeMenuProps = (props: SuggestionProps<MentionItem>, waiting = false) => {
        const items = props.items ?? [];
        const { loaded, error } = corpus.snapshot();
        return {
          items,
          query: props.query ?? '',
          selectedIndex,
          onSelect,
          loading: waiting || (!loaded && !error),
          error,
          hasMore: items.length >= MAX_MENTION_ITEMS,
        };
      };

      const rerender = (waiting = false) => {
        if (!renderer || !currentProps) return;
        renderer.updateProps(computeMenuProps(currentProps, waiting));
      };

      function present(props: SuggestionProps<MentionItem>) {
        if (!renderer || props !== currentProps || !corpus.accepts(props.items) || props.items === lastPublished) return;
        const first = lastPublished === null;
        lastPublished = props.items;
        selectedIndex = Math.min(selectedIndex, Math.max(0, props.items.length - 1));
        publishSelectableCount(props);
        rerender();
        if (first) reveal?.();
        else doPosition?.();
      }

      return {
        onBeforeStart(props: SuggestionProps<MentionItem>) {
          currentProps = props;
          selectedIndex = 0;
          publishSelectableCount(props);
          const result = createSuggestionPopup(() => currentProps, 'composer-mention');
          posState.popup = result.popup;
          doPosition = result.doPosition;
          reveal = result.reveal;
          renderer = new ReactRenderer(ComposerMentionMenu, {
            props: computeMenuProps(props),
            editor: props.editor,
          });
          result.popup.appendChild(renderer.element);
          posState.stopAutoUpdate = result.startAutoUpdate();
        },

        onBeforeUpdate(props: SuggestionProps<MentionItem>) {
          currentProps = props;
          publishSelectableCount(props);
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
            rerender();
            return true;
          }
          if (event.key === 'ArrowUp') {
            if (items.length === 0) return false;
            selectedIndex = (selectedIndex - 1 + items.length) % items.length;
            rerender();
            return true;
          }
          if (event.key === 'Enter' || event.key === 'Tab') {
            const item = items[selectedIndex];
            if (!item) return false;
            currentProps.command(item);
            return true;
          }
          return false;
        },

        onExit() {
          destroySuggestionPopup(posState);
          doPosition = null;
          reveal = null;
          renderer?.destroy();
          renderer = null;
          currentProps = null;
          selectedIndex = 0;
          if (publishedView !== null) {
            clearSuggestionSelectableCount(publishedView);
            publishedView = null;
          }
          lastPublished = null;
          corpus.reset();
        },
      };
    },
  });
}

export type ComposerAttachmentPart = Extract<AttachmentPart, { kind: 'file' | 'folder' }>;

export function serializeComposerContent(editor: Editor): {
  instruction: string;
  mentions: string[];
  attachments: ComposerAttachmentPart[];
} {
  const mentions: string[] = [];
  const attachments: ComposerAttachmentPart[] = [];
  const seen = new Set<string>();
  const lines: string[] = [];

  editor.state.doc.forEach((block) => {
    let line = '';
    block.forEach((inline) => {
      if (inline.type.name === 'composerMention') {
        const path = String(inline.attrs.path ?? '');
        if (path !== '') {
          line += `@${path}`;
          if (!seen.has(path)) {
            seen.add(path);
            mentions.push(path);
            const label = String(inline.attrs.label ?? '');
            const kind =
              inline.attrs.mentionKind === 'folder' ? ('folder' as const) : ('file' as const);
            attachments.push({ kind, path, name: label !== '' ? label : path });
          }
        }
      } else if (inline.type.name === 'composerCommand') {
        line += `/${String(inline.attrs.name ?? '')}`;
      } else if (inline.isText) {
        line += inline.text ?? '';
      } else if (inline.type.name === 'hardBreak') {
        line += '\n';
      }
    });
    lines.push(line);
  });

  return { instruction: lines.join('\n').trim(), mentions, attachments };
}

export function isComposerEmpty(editor: Editor): boolean {
  const { instruction, mentions } = serializeComposerContent(editor);
  return instruction === '' && mentions.length === 0;
}
