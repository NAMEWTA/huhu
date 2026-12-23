import type { IBuffer, IBufferLine, IBufferRange } from "@xterm/xterm";
import type { HighlightMatch } from "./terminal-highlight-patterns.js";

type TerminalPosition = IBufferRange["start"];
type Part = { row: number; line: IBufferLine; offset: number; text: string };

export function wrappedColumns(line: IBufferLine, next: IBufferLine, cols: number) {
  // A wide cell pushed to the next row leaves one empty padding cell.
  return next.getCell(0)?.getWidth() === 2 && line.getCell(cols - 1)?.getChars() === "" ? cols - 1 : cols;
}

function readLine(buffer: IBuffer, cols: number, row: number) {
  const parts: Part[] = [];
  let text = "";
  while (row < buffer.length) {
    const line = buffer.getLine(row);
    if (!line) break;
    const next = buffer.getLine(row + 1);
    const wrapped = next?.isWrapped ?? false;
    const value = line.translateToString(!wrapped, 0, next?.isWrapped ? wrappedColumns(line, next, cols) : cols);
    parts.push({ row, line, offset: text.length, text: value });
    text += value;
    row++;
    if (!wrapped) break;
  }
  return { parts, text, nextRow: row };
}

function toCell(part: Part, offset: number, cols: number, end: boolean): number {
  if (offset <= 0) return 0;
  let position = 0;
  for (let column = 0; column < cols; column++) {
    const cell = part.line.getCell(column);
    if (!cell) break;
    const width = cell.getWidth();
    if (width === 0) continue;
    const next = position + (cell.getChars().length || 1);
    if (offset < next) return column + (end ? width : 0);
    if (offset === next) return column + width;
    position = next;
  }
  return cols;
}

function range(parts: readonly Part[], cols: number, offset: number, size: number): IBufferRange {
  const start = parts.findLast(({ offset: begin }) => begin <= offset)!;
  const endOffset = offset + size;
  const final = parts.findLast(({ offset: begin }) => begin < endOffset)!;
  return {
    start: { x: toCell(start, offset - start.offset, cols, false), y: start.row },
    end: { x: toCell(final, endOffset - final.offset, cols, true), y: final.row },
  };
}

export function searchTerminal(
  buffer: IBuffer,
  cols: number,
  query: string,
  direction: "next" | "previous",
  origin?: TerminalPosition,
): IBufferRange | undefined {
  if (!query) return;
  let fallback: IBufferRange | undefined;
  let nearest: IBufferRange | undefined;
  const forward = direction === "next";
  for (let row = 0; row < buffer.length;) {
    const { parts, text, nextRow } = readLine(buffer, cols, row);
    if (nextRow <= row) break;
    const outer = forward ? text.indexOf(query) : text.lastIndexOf(query);
    if (outer >= 0) {
      if (!fallback || !forward) fallback = range(parts, cols, outer, query.length);
      if (!origin) {
        if (forward) return fallback;
      } else if (origin.y >= row && origin.y < nextRow) {
        const part = parts[origin.y - row]!;
        const offset = part.offset + part.line.translateToString(false, 0, origin.x).length;
        if (forward || offset > 0) {
          const found = forward ? text.indexOf(query, offset + 1) : text.lastIndexOf(query, offset - 1);
          if (found >= 0) {
            nearest = range(parts, cols, found, query.length);
            if (forward) return nearest;
          }
        }
      } else if (forward ? row > origin.y : nextRow <= origin.y) {
        nearest = range(parts, cols, outer, query.length);
        if (forward) return nearest;
      }
    }
    row = nextRow;
  }
  return nearest ?? fallback;
}

export function terminalHttpUrl(value: string): string | undefined {
  if (value.length > 4096 || /[\p{Cc}\s]/u.test(value) || !/^https?:\/\//iu.test(value)) return;
  try {
    const url = new URL(value);
    if (url.username || url.password || !url.hostname) return;
    return url.href;
  } catch {
    return;
  }
}

export function terminalHighlightViewport(buffer: IBuffer, cols: number, firstRow: number, rows: number) {
  const parts: Part[] = [];
  let text = "";
  for (let row = firstRow; row < firstRow + rows; row++) {
    const line = buffer.getLine(row);
    if (!line) break;
    const next = row + 1 < firstRow + rows ? buffer.getLine(row + 1) : undefined;
    const wrapped = next?.isWrapped ?? false;
    const value = line.translateToString(!wrapped, 0, next?.isWrapped ? wrappedColumns(line, next, cols) : cols);
    parts.push({ row, line, offset: text.length, text: value });
    text += value;
    if (next && !wrapped) text += "\n";
  }
  return {
    text,
    ranges(matches: readonly HighlightMatch[]) {
      const ranges: { start: TerminalPosition; end: TerminalPosition; ruleIndex: number }[] = [];
      for (const { offset, length, ruleIndex } of matches) {
        for (const part of parts) {
          const from = Math.max(offset, part.offset);
          const to = Math.min(offset + length, part.offset + part.text.length);
          if (to <= from) continue;
          ranges.push({ ...range([part], cols, from, to - from), ruleIndex });
          if (ranges.length >= 128) return ranges;
        }
      }
      return ranges;
    },
  };
}

const referencePattern =
  /^(?:file:\/\/[^\p{Cc}]+|(?:[a-z0-9_.-]+\/)?t[0-9a-z]+|(?:(?:[a-z]:)?[/\\]|\.\.?[/\\]|[\p{L}\p{N}_-][\p{L}\p{N}_.-]*[/\\])[^\s<>:"'|?*]+(?::[0-9]+(?::[0-9]+)?)?)$/iu;

export function terminalReference(value: string): string | undefined {
  return referencePattern.test(value) ? value : undefined;
}

export function terminalLinks(
  buffer: IBuffer,
  cols: number,
  row: number,
  references = false,
): { range: IBufferRange; text: string }[] {
  let first = row;
  while (first > 0 && buffer.getLine(first)?.isWrapped) first--;
  const { parts, text } = readLine(buffer, cols, first);
  const matcher = references ? /[^\s<>"'`]+/gu : /https?:\/\/[^\s<>"'`]+/giu;
  return [...text.matchAll(matcher)].slice(0, 1024).flatMap((match) => {
    let value = match[0].replace(/[.,;!?]+$/gu, "");
    let extra = value.split(")").length - value.split("(").length;
    while (extra-- > 0 && value.endsWith(")")) value = value.slice(0, -1);
    const leading = references ? (/^[([{]+/u.exec(value)?.[0].length ?? 0) : 0;
    value = value.slice(leading).replace(/[\]}]+$/gu, "");
    if (!terminalHttpUrl(value) && !(references && terminalReference(value))) return [];
    const position = range(parts, cols, match.index + leading, value.length);
    return position.start.y <= row && position.end.y >= row ? [{ range: position, text: value }] : [];
  });
}
