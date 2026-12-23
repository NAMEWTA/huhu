type Box = { left: number; top: number; right: number; bottom: number };
type Scrollport = Box & { scrollTop: number; clientHeight: number; scrollHeight: number };

export type TerminalGeometry = {
  window: Box;
  main: Scrollport | null;
  canvas: Scrollport | null;
  screen: Box | null;
  firstRow: Box | null;
  cursorRow: Box | null;
  observed: { isIntersecting: boolean; intersection: Box } | null;
};

function overlap(a: Box, b: Box): Box {
  return {
    left: Math.max(a.left, b.left),
    top: Math.max(a.top, b.top),
    right: Math.min(a.right, b.right),
    bottom: Math.min(a.bottom, b.bottom),
  };
}

function extent(box: Box | null) {
  return { width: box ? Math.max(0, box.right - box.left) : 0, height: box ? Math.max(0, box.bottom - box.top) : 0 };
}

function viewport(g: TerminalGeometry) {
  const bounds = g.main ? overlap(g.window, g.main) : g.window;
  return g.canvas && overlap(bounds, g.canvas);
}

// The native observer also accounts for clipping between the canvas and xterm.
export function terminalIntersection(g: TerminalGeometry) {
  const port = viewport(g);
  const clipped = (box: Box | null) => extent(port && box && overlap(port, box));
  const screen = clipped(g.screen);
  const actual = extent(g.observed?.intersection ?? null);
  return {
    inWindow: extent(g.screen && overlap(g.screen, g.window)),
    inCanvas: extent(g.screen && g.canvas && overlap(g.screen, g.canvas)),
    screen,
    firstRow: clipped(g.firstRow),
    cursorRow: clipped(g.cursorRow),
    visible:
      screen.width > 0 && screen.height > 0 && !!g.observed?.isIntersecting && actual.width > 0 && actual.height > 0,
  };
}

// Post-failure comparison only. Keep part of the upper screen above the new first row.
export function diagnosticScrollTop(upper: TerminalGeometry, lower: TerminalGeometry): number | null {
  const port = viewport(lower);
  const { canvas, screen, firstRow } = lower;
  if (!port || !canvas || !screen || !firstRow || !upper.screen || !terminalIntersection(upper).visible) return null;
  if (lower.observed?.isIntersecting !== false || screen.top < canvas.bottom || upper.screen.bottom > screen.top)
    return null;
  if (
    extent(overlap(screen, port)).width <= 0 ||
    extent(overlap(screen, upper.screen)).width <= 0 ||
    firstRow.bottom <= firstRow.top
  )
    return null;
  const min = Math.ceil(firstRow.bottom - port.bottom);
  const max = Math.floor(
    Math.min(
      upper.screen.bottom - port.top - 1,
      firstRow.top - port.top,
      canvas.scrollHeight - canvas.clientHeight - canvas.scrollTop,
    ),
  );
  if (min <= 0 || min > max) return null;
  return canvas.scrollTop + Math.floor((min + max) / 2);
}
