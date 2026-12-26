import { useEffect, useState } from "react";

type QueryPage = "list" | "review";
const blank = { list: "", review: "" };
// Keep each tab's input, but never admit a read for an intermediate keystroke
// or for a hidden tab. A cleared query can go directly to its first page.
export function useMemoryFilter(page: QueryPage | null) {
  const [drafts, setDrafts] = useState(blank);
  const [settled, setSettled] = useState(blank);
  const query = page ? drafts[page] : "";
  const next = query.trim();
  const previous = page ? settled[page] : "";
  useEffect(() => {
    if (!page || previous === next) return;
    const accept = () => setSettled((state) => (state[page] === next ? state : { ...state, [page]: next }));
    if (!next) {
      accept();
      return;
    }
    const timer = setTimeout(accept, 250);
    return () => clearTimeout(timer);
  }, [page, next, previous]);
  const setQuery = (value: string) => {
    if (page) setDrafts((state) => (state[page] === value ? state : { ...state, [page]: value }));
  };
  return { query, setQuery, term: next ? previous || "*" : "*", pending: !!page && !!next && next !== previous };
}
