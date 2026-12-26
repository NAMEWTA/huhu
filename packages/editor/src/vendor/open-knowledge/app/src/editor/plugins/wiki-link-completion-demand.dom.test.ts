import { CompletionContext, type CompletionSource } from '@codemirror/autocomplete';
import { markdown } from '@codemirror/lang-markdown';
import { EditorState } from '@codemirror/state';
import { afterEach, expect, test, vi } from 'vitest';
import { createWikiLinkSourceExtension } from './wiki-link-source';

const events = vi.hoisted(() => ({ loaded: 0 }));
vi.mock('@inkeep/open-knowledge-core/search/workspace-search', async (original) => {
  const source =
    await original<typeof import('@inkeep/open-knowledge-core/search/workspace-search')>();
  events.loaded++;
  return source;
});
afterEach(() => {
  vi.unstubAllGlobals();
});

test('the real Markdown CodeMirror language service leaves ordinary text, [[ and page# cold, then yields exact page/anchor options', async () => {
  const docs = ['a/alpha', 'z/alpha', 'a/方案'];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: unknown) => {
      const href = String(input);
      if (href.includes('/api/pages'))
        return Response.json({
          pages: docs.map((docName) => ({
            docName,
            title: docName.split('/').pop(),
            docExt: '.md',
            size: 1,
            modified: '2026-01-01T00:00:00.000Z',
          })),
        });
      if (href.includes('/api/page-headings'))
        return Response.json({
          docName: 'a/alpha',
          headings: [{ level: 2, text: '重要', slug: '重要' }],
        });
      return Response.json({ documents: [] });
    }),
  );
  async function options(doc: string) {
    const state = EditorState.create({
      doc,
      extensions: [markdown(), createWikiLinkSourceExtension()],
    });
    const context = new CompletionContext(state, doc.length, true);
    const services = state.languageDataAt<CompletionSource>('autocomplete', doc.length);
    expect(services.length).toBeGreaterThan(0);
    const results = await Promise.all(services.map((service) => service(context)));
    return results.find((result) => result && result.filter === false)?.options ?? [];
  }
  expect(await options('ordinary text')).toEqual([]);
  expect((await options('[[')).map((row) => row.detail)).toEqual(docs);
  expect((await options('[[a/alpha#')).map((row) => row.label)).toEqual(['重要']);
  expect(events.loaded).toBe(0);
  const page = await options('[[alpha');
  const anchor = await options('[[a/alpha#重要');
  expect(events.loaded).toBe(1);
  const sync = await import('../extensions/wiki-link-suggestion');
  const expected = sync.filterPages(
    docs.map((docName) => ({ docName, title: docName.split('/').pop()! })),
    'alpha',
  );
  expect(page.map((row) => row.detail)).toEqual(expected.map((row) => row.docName));
  expect(anchor.map((row) => [row.label, row.detail])).toEqual([['重要', 'H2']]);
});
