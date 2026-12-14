import type { Terminal } from "@xterm/xterm";
import { wrappedColumns } from "./terminal-content.js";

type Grid = { cols: number; rows: number };

/** xterm 6 reflows cells but clamps cursorX. Track the insertion point in cells from the first soft-wrapped row. */
export function resizeShellGrid(term: Terminal, { cols, rows }: Grid) {
  const buffer = term.buffer.active;
  if (term.cols === cols || buffer.type !== "normal" || !term.options.reflowCursorLine) {
    if (term.cols !== cols || term.rows !== rows) term.resize(cols, rows);
    return;
  }
  const cursorRow = buffer.baseY + buffer.cursorY;
  let start = cursorRow;
  let offset = buffer.cursorX;
  while (start > 0 && buffer.getLine(start)?.isWrapped) {
    offset += wrappedColumns(buffer.getLine(start - 1)!, buffer.getLine(start)!, term.cols);
    start--;
  }
  const anchor = term.registerMarker(start - cursorRow);
  try {
    term.resize(cols, rows);
    if (!anchor || anchor.isDisposed || term.buffer.active !== buffer) return;
    let row = anchor.line;
    while (buffer.getLine(row + 1)?.isWrapped) {
      const width = wrappedColumns(buffer.getLine(row)!, buffer.getLine(row + 1)!, cols);
      if (offset < width) break;
      offset -= width;
      row++;
    }
    const y = row - buffer.baseY;
    if (y < 0 || y >= rows || offset > cols || (y === buffer.cursorY && offset === buffer.cursorX)) return;
    // The public buffer is read-only. Update xterm 6 synchronously, before the next
    // byte in this parse. Queuing CUP here could split a VT sequence or overtake output.
    const active = (term as unknown as { _core: { buffer: { x: number; y: number } } })._core.buffer;
    active.x = offset; // x === cols represents a pending wrap.
    active.y = y;
    term.refresh(0, rows - 1);
  } finally {
    anchor?.dispose();
  }
}

/** HC terminates the screen portion of first_paint with DECSET/DECRST 9001.
 * Let xterm parse it across arbitrary DATA boundaries before consuming live output. */
export function beginShellPaint(term: Terminal, source: Grid, complete: () => void) {
  const target = { cols: term.cols, rows: term.rows };
  term.options.reflowCursorLine = true;
  if (source.cols !== target.cols || source.rows !== target.rows) term.resize(source.cols, source.rows);
  const finish = (): void => {
    for (const hook of hooks) hook.dispose();
    resizeShellGrid(term, target);
  };
  const hooks = ["h", "l"].map((final) =>
    term.parser.registerCsiHandler({ prefix: "?", final }, (params) => {
      if (params.length === 1 && params[0] === 9001) {
        finish();
        complete();
      }
      return false;
    }),
  );
  return { target, finish };
}
