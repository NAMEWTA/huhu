import { describe, expect, test, vi } from 'vitest';
import { createMentionCorpus } from '../composer-mention/composer-mention';
import { makeWikiLinkRankDemand } from './wiki-link-rank-demand';
import { createWikiLinkItems } from './wiki-link-items';
import type { PageItem } from './wiki-link-defaults';
import * as exact from './wiki-link-ranking';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
const pages: PageItem[] = [
  { docName: 'connected', title: 'Shared guide' },
  { docName: 'current', title: 'Shared guide' },
  { docName: '.agents/demo.md', title: 'Shared guide' },
  { kind: 'folder', docName: 'guides', title: 'Guides' },
  { kind: 'asset', docName: '/图像/Shared.svg', title: 'Shared.svg' },
];
const context = { currentDocName: 'current', connectedDocNames: new Set(['connected']) };
const headings = [
  { level: 3, text: '设备', slug: '设备' },
  { level: 2, text: 'Guide', slug: 'guide-2' },
  { level: 1, text: 'Guide', slug: 'guide' },
];
function reads() {
  return {
    pages: vi.fn(async () => pages),
    headings: vi.fn(async () => headings),
    context: vi.fn(async () => context),
  };
}

describe('one exact search owner, without an alternate ranking or index', () => {
  test('empty [[ and empty page# use their original orders without loading; concurrent nonempty page/anchor use one module', async () => {
    const call = deferred<typeof exact>();
    const load = vi.fn(() => call.promise);
    const wiki = createWikiLinkItems(reads(), makeWikiLinkRankDemand(load));
    expect(await wiki.getItems('')).toEqual(exact.buildSuggestionItems(pages, '', context));
    expect(await wiki.getItems('current#')).toEqual(
      exact.buildAnchorItems('current', headings, ''),
    );
    expect(load).not.toHaveBeenCalled();
    const page = wiki.getItems('Shared');
    const anchor = wiki.getItems('current#Guide');
    await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(1));
    call.resolve(exact);
    const [first, latest] = await Promise.all([page, anchor]);
    expect(first).toEqual(exact.buildSuggestionItems(pages, 'Shared', context));
    expect(latest).toEqual(exact.buildAnchorItems('current', headings, 'Guide'));
    expect(wiki.accepts(first)).toBe(false);
    expect(wiki.accepts(latest)).toBe(true);
    expect(await wiki.getItems('missing')).toEqual(
      exact.buildSuggestionItems(pages, 'missing', context),
    );
    expect(load).toHaveBeenCalledTimes(1);
  });

  test('a rejected chunk exposes a recoverable failure, never displays approximate matches, and retries the same exact query', async () => {
    const load = vi
      .fn<() => Promise<typeof exact>>()
      .mockRejectedValueOnce(new Error('unavailable'))
      .mockResolvedValue(exact);
    const demand = makeWikiLinkRankDemand(load);
    const wiki = createWikiLinkItems(reads(), demand);
    const first = await wiki.getItems('Shared');
    expect(first.map((item) => item.kind)).toEqual(['create']);
    expect(wiki.status('Shared').error).not.toBeNull();
    expect(await wiki.getItems('Shared')).toEqual(
      exact.buildSuggestionItems(pages, 'Shared', context),
    );
    expect(wiki.status('Shared').error).toBeNull();
    expect(load).toHaveBeenCalledTimes(2);
  });

  test('dismiss/reopen with the same query cannot publish an old result or cache an old RPC', async () => {
    const oldPages = deferred<PageItem[]>();
    const source = reads();
    source.pages.mockImplementationOnce(() => oldPages.promise);
    const wiki = createWikiLinkItems(
      source,
      makeWikiLinkRankDemand(async () => exact),
    );
    const old = wiki.getItems('Shared');
    wiki.reset();
    const fresh = await wiki.getItems('Shared');
    oldPages.resolve([{ docName: 'old', title: 'Shared' }]);
    const stale = await old;
    expect(wiki.accepts(stale)).toBe(false);
    expect(wiki.accepts(fresh)).toBe(true);
    expect(await wiki.getItems('Shared')).toEqual(fresh);
    expect(source.pages).toHaveBeenCalledTimes(2);
  });

  test('mention search failure and late completion do not supplant a newer empty @ or lose the raw field on retry', async () => {
    const attempt = deferred<typeof exact>();
    const load = vi
      .fn<() => Promise<typeof exact>>()
      .mockImplementationOnce(() => attempt.promise)
      .mockResolvedValue(exact);
    const mention = createMentionCorpus(async () => pages, makeWikiLinkRankDemand(load));
    const slow = mention.getItems('Shared');
    const empty = await mention.getItems('', { currentDocName: 'current', recentPaths: [] });
    attempt.reject(new Error('transient'));
    const failed = await slow;
    expect(failed).toEqual([]);
    expect(mention.accepts(failed)).toBe(false);
    expect(mention.accepts(empty)).toBe(true);
    expect(mention.snapshot()).toEqual({ loaded: true, error: false });
    const retried = await mention.getItems('Shared');
    expect(retried.map((row) => row.docName)).toEqual(
      exact.filterPages(pages, 'Shared').map((row) => row.docName),
    );
    expect(load).toHaveBeenCalledTimes(2);
  });
});
