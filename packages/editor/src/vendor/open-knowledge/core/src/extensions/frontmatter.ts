import { FRONTMATTER_RE } from '@huhu/vault/frontmatter-fence';
import type * as Y from 'yjs';

export { FRONTMATTER_RE };

export const FM_FENCE_LINE_RE = /^---[ \t]*$/;
const FM_OPEN_FENCE_MIN_BYTES = 5;

export function detectOpenFencePrefix(raw: string): boolean {
  return /^\uFEFF?---/.test(raw);
}

export function touchesFmRegion(
  event: Pick<Y.YTextEvent, 'delta'>,
  fmLength: number,
  hasOpenFencePrefix: boolean,
): boolean {
  if (fmLength === 0 && hasOpenFencePrefix) {
    return true;
  }
  const threshold = fmLength > 0 ? fmLength : FM_OPEN_FENCE_MIN_BYTES;
  let cursor = 0;
  for (const op of event.delta) {
    if (typeof op.retain === 'number') {
      cursor += op.retain;
      continue;
    }
    if (typeof op.insert === 'string') {
      if (cursor < threshold) return true;
      cursor += op.insert.length;
      continue;
    }
    if (op.insert !== undefined) {
      if (cursor < threshold) return true;
      cursor += 1;
      continue;
    }
    if (typeof op.delete === 'number') {
      if (cursor < threshold) return true;
    }
  }
  return false;
}

export function stripFrontmatter(markdown: string): { frontmatter: string; body: string } {
  const match = markdown.match(FRONTMATTER_RE);
  if (match) {
    return {
      frontmatter: match[0],
      body: markdown.slice(match[0].length),
    };
  }
  return { frontmatter: '', body: markdown };
}

export function prependFrontmatter(frontmatter: string, body: string): string {
  if (!frontmatter) return body;
  if (body === '' || /\r?\n$/.test(frontmatter)) return frontmatter + body;
  return frontmatter + (frontmatter.includes('\r\n') ? '\r\n' : '\n') + body;
}

export function unwrapFrontmatterFences(fenced: string): string {
  if (fenced === '') return '';
  const match = fenced.match(FRONTMATTER_RE);
  if (!match) return fenced;
  const body = match[2] ?? '';
  return body.replace(/\r?\n$/, '');
}
