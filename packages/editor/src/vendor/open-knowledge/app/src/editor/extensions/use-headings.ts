import { useOkFetch } from '@/lib/ok-fetch';
import type { HeadingEntry } from '@inkeep/open-knowledge-core/utils/slug';
import { useEffect, useMemo, useState } from 'react';
import { fetchHeadings } from './wiki-link-data';

export function useHeadings(docName: string, enabled: boolean): HeadingEntry[] | null {
  const request = useOkFetch();
  const query = useMemo(
    () => enabled && docName ? { request, docName } : null,
    [request, docName, enabled],
  );
  const [result, setResult] = useState<{ query: typeof query; headings: HeadingEntry[] } | null>(null);

  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    const { signal } = controller;
    void fetchHeadings(query.docName, (input, init) => query.request(input, { ...init, signal }))
      .then((headings) => {
        if (!signal.aborted) setResult({ query, headings });
      })
      .catch(() => {
        if (!signal.aborted) setResult({ query, headings: [] });
      });
    return () => controller.abort();
  }, [query]);

  return query && result?.query === query ? result.headings : null;
}
