import { expect, test, vi } from 'vitest';
import type { PageItem } from './wiki-link-suggestion';

const loaded = vi.hoisted(() => ({ modules: 0, indices: 0 }));
vi.mock('@inkeep/open-knowledge-core/search/workspace-search', async (original) => {
  const source =
    await original<typeof import('@inkeep/open-knowledge-core/search/workspace-search')>();
  loaded.modules++;
  return {
    ...source,
    createWorkspaceSearchCorpus(...args: Parameters<typeof source.createWorkspaceSearchCorpus>) {
      loaded.indices++;
      return source.createWorkspaceSearchCorpus(...args);
    },
  };
});

test('importing the three production suggestion owners and opening empty @ leave the search engine cold', async () => {
  const { createMentionCorpus } = await import('../composer-mention/composer-mention');
  const { createWikiLinkSourceExtension } = await import('../plugins/wiki-link-source');
  const { WikiLink } = await import('./wiki-link');
  await import('./use-headings');
  expect(WikiLink.name).toBe('wikiLink');
  expect(createWikiLinkSourceExtension()).toBeTruthy();
  expect(loaded.modules).toBe(0);

  const pages: PageItem[] = [
    { docName: 'z/alpha', title: 'Alpha' },
    { docName: 'a/alpha', title: 'Alpha' },
    { docName: '笔记/阿尔法', title: '阿尔法' },
    { docName: '/files/alpha.png', title: 'alpha.png', kind: 'asset' },
    { docName: 'alpha-folder', title: 'Alpha', kind: 'folder' },
  ];
  const read = vi.fn(async () => pages);
  const mentions = createMentionCorpus(read);
  const empty = await mentions.getItems('', {
    currentDocName: 'a/alpha',
    recentPaths: ['files/alpha.png'],
  });
  expect(empty.slice(0, 2).map((row) => row.docName)).toEqual(['a/alpha', '/files/alpha.png']);
  expect([loaded.modules, loaded.indices]).toEqual([0, 0]);

  const [one, two] = await Promise.all([mentions.getItems('alpha'), mentions.getItems('阿尔法')]);
  expect([loaded.modules, loaded.indices]).toEqual([1, 1]);
  expect(read).toHaveBeenCalledTimes(1);
  const originalApi = await import('./wiki-link-suggestion');
  for (const [actual, query] of [
    [one, 'alpha'],
    [two, '阿尔法'],
  ] as const) {
    const synchronous = originalApi.filterPages(pages, query);
    expect(Array.isArray(synchronous)).toBe(true);
    expect(actual.map((row) => row.docName)).toEqual(synchronous.map((row) => row.docName));
  }
  expect((await mentions.getItems('alpha')).map((row) => row.docName)).toEqual(
    one.map((row) => row.docName),
  );
  expect([loaded.modules, loaded.indices]).toEqual([1, 1]);
});
