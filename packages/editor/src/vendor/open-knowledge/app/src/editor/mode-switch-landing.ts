import { EditorSelection } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import type * as Y from 'yjs';
import { editorToolbarOverlapPx } from '@/lib/editor-toolbar-overlap';
import { getEditorForDoc } from './active-editor';
import { type LandingHandle, startLanding, type TargetMetrics } from './landing-controller';
import { findScrollContainer, getSharedResolver, resolveSourceLandingTarget } from './mode-switch-anchor';
import { flashSourceLanding } from './plugins/landing-flash-source';
import { registerLandingScrollOwner } from './scroll-restore-coordination';
import { clearPendingSourceNavigation, type SelectionOffsetNavigation } from './source-editor-navigation';
import type { EditorModeValue } from './use-editor-mode';
import { getEditorView } from './utils/get-editor-view';

export {
  buildSourceLandingNav,
  buildWysiwygLandingNav,
  captureModeSwitchAnchor,
  requestViewInSource,
  resolveSourceLandingTarget,
  resolveWysiwygLandingTarget,
  startWysiwygLanding,
  wysiwygTargetMetrics,
} from './mode-switch-anchor';

function safeCoordsAtPos(view: EditorView, pos: number): ReturnType<EditorView['coordsAtPos']> {
  try {
    return view.coordsAtPos(pos);
  } catch {
    return null;
  }
}

export function sourceTargetMetrics(
  view: EditorView,
  container: HTMLElement,
  offset: number,
): TargetMetrics | null {
  const clamped = Math.max(0, Math.min(offset, view.state.doc.length));
  const containerTop = container.getBoundingClientRect().top;
  const coords = safeCoordsAtPos(view, clamped);
  if (coords) {
    return {
      top: coords.top - containerTop + container.scrollTop,
      height: coords.bottom - coords.top,
    };
  }
  try {
    const block = view.lineBlockAt(clamped);
    const cmDocTop = view.documentTop - containerTop + container.scrollTop;
    return { top: cmDocTop + block.top, height: block.height };
  } catch {
    return null;
  }
}

export function startSourceLanding(params: {
  view: EditorView;
  docName: string;
  navigation: SelectionOffsetNavigation;
  ydoc: Y.Doc;
  transition?: { from: EditorModeValue; to: EditorModeValue };
}): LandingHandle | null {
  const { view, docName, navigation, ydoc, transition } = params;
  const wysiwygEditor = getEditorForDoc(docName);
  const pmDoc = wysiwygEditor ? getEditorView(wysiwygEditor)?.state.doc : undefined;
  if (!pmDoc) return null;
  const resolved = resolveSourceLandingTarget(navigation, {
    source: view.state.doc.toString(),
    pmDoc,
    ydoc,
    resolver: getSharedResolver(),
  });
  if (!resolved) return null;
  const container = findScrollContainer();
  if (!container) return null;
  const target = resolved;
  const isJump = navigation.intent === 'jump';
  const landingOffset = isJump ? target.point : target.blockStart;
  view.dispatch({ effects: EditorView.scrollIntoView(landingOffset, { y: 'start' }) });

  let cancelled = false;
  let handle: LandingHandle | null = null;
  const pendingOwner = registerLandingScrollOwner(docName, {
    yieldsToNavigation: !isJump,
    supersede: () => {
      cancelled = true;
      pendingOwner.release();
    },
  });
  const MAX_RENDER_FRAMES = 8;
  const beginWhenRendered = (attempt: number): void => {
    if (cancelled) return;
    if (safeCoordsAtPos(view, landingOffset) === null && attempt < MAX_RENDER_FRAMES) {
      requestAnimationFrame(() => beginWhenRendered(attempt + 1));
      return;
    }
    try {
      if (isJump) {
        view.dispatch({ selection: EditorSelection.cursor(landingOffset) });
        view.focus();
      }
    } finally {
      pendingOwner.release();
    }
    handle = startLanding({
      docName,
      container,
      contentColumn: view.contentDOM,
      measureTarget: () => sourceTargetMetrics(view, container, landingOffset),
      placement: isJump ? 'center' : 'top',
      intent: isJump ? 'jump' : 'toggle',
      grade: target.confidence,
      landedMode: 'source',
      transition,
      toolbarOffset: editorToolbarOverlapPx(),
      onOutcome: isJump
        ? (outcome) => {
            if (outcome.status === 'landed') {
              flashSourceLanding(view, target.blockStart, target.blockEnd, target.confidence);
            }
          }
        : undefined,
      onDiscardQueuedTarget: () => clearPendingSourceNavigation(docName),
    });
  };
  beginWhenRendered(0);
  return {
    cancel: (reason) => {
      cancelled = true;
      pendingOwner.release();
      handle?.cancel(reason);
    },
  };
}
