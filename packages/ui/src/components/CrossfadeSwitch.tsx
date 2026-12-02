import * as React from "react";
import { MOTION_TOKENS, useMotionPolicy } from "./motion.js";

/**
 * peer: 03, siblings of one surface fade through each other for 200ms.
 * zoom: 04, the incoming pane grows out of the trigger the user activated.
 * instant: no visual transition; used when the owner already knows the change is not a navigation.
 */
export type CrossfadeMode = "peer" | "zoom" | "instant";

/** Viewport (client) coordinates of the activated trigger's centre. The switch converts them to its own box. */
export interface CrossfadeOrigin {
  x: number;
  y: number;
}

export interface CrossfadePane {
  key: string;
  node: React.ReactNode;
  /** Restore the last focused control on return if navigation has left focus unclaimed. */
  restoreFocus?: boolean;
}

export interface CrossfadeSwitchProps extends Omit<React.HTMLAttributes<HTMLDivElement>, "children"> {
  /** The pane the user wants. Only the latest intent is ever animated. */
  activeKey: string | null;
  /**
   * Panes the owner currently wants mounted. Every pane that is not `activeKey` stays mounted but hidden and inert,
   * which is how a stateful pane (an editor) survives while another pane is shown. A pane that is dropped from this
   * list keeps its last node for the duration of its exit and is then unmounted.
   */
  panes: readonly CrossfadePane[];
  mode?: CrossfadeMode;
  /** Used by `zoom`. A missing or illegal origin falls back to `peer`. */
  origin?: CrossfadeOrigin | null;
  paneClassName?: string;
}

interface Leaving {
  key: string;
  node: React.ReactNode;
  token: number;
  mode: "peer" | "zoom";
  origin: CrossfadeOrigin | null;
}

const legalOrigin = (origin: CrossfadeOrigin | null | undefined): origin is CrossfadeOrigin => Boolean(origin && Number.isFinite(origin.x) && Number.isFinite(origin.y));

const CrossfadePaneActive = React.createContext(true);

/** Retained panes can release sensitive or interactive content on the same render that deactivates them. */
export function useCrossfadePaneActive(): boolean {
  return React.useContext(CrossfadePaneActive);
}

/**
 * Cross-fade between sibling panes. The incoming pane is committed and interactive in the same render that starts the
 * animation, so lazy module code or data never delays the first visual response. The outgoing pane is inert and
 * aria-hidden immediately; it only lingers as a picture. A newer navigation cancels the previous one on the spot.
 */
export function CrossfadeSwitch({ activeKey, panes, mode = "peer", origin = null, className = "", paneClassName = "", ...rest }: CrossfadeSwitchProps) {
  const { reduced } = useMotionPolicy();
  const parentActive = useCrossfadePaneActive();
  const [tracked, setTracked] = React.useState(activeKey);
  const [seq, setSeq] = React.useState(0);
  const [leaving, setLeaving] = React.useState<Leaving | null>(null);
  const committed = React.useRef(panes);
  const rootRef = React.useRef<HTMLDivElement>(null);
  const paneElements = React.useRef(new Map<string, HTMLDivElement>());
  const lastFocus = React.useRef(new Map<string, HTMLElement>());

  // A change of intent is derived while rendering so the first painted frame already has both layers.
  if (tracked !== activeKey) {
    setTracked(activeKey);
    const previous = tracked === null ? undefined : committed.current.find((pane) => pane.key === tracked);
    if (previous && !reduced && mode !== "instant") {
      setSeq(seq + 1);
      setLeaving({ key: previous.key, node: previous.node, token: seq + 1, mode, origin });
    } else if (leaving) {
      setLeaving(null);
    }
  }

  React.useLayoutEffect(() => {
    committed.current = panes;
    for (const [key, target] of lastFocus.current) {
      if (!panes.some((pane) => pane.key === key) || !paneElements.current.get(key)?.contains(target)) lastFocus.current.delete(key);
    }
  });

  React.useLayoutEffect(() => {
    if (!parentActive || activeKey === null) return;
    const target = lastFocus.current.get(activeKey);
    if (!target || target.closest("[inert], [hidden], :disabled")) return;
    const { activeElement, body, documentElement } = target.ownerDocument;
    // A tab button, dialog or deep link may already have put focus at its destination.
    if (activeElement && activeElement !== body && activeElement !== documentElement && !activeElement.closest("[inert]")) return;
    target.focus({ preventScroll: true });
  }, [activeKey, parentActive]);

  React.useLayoutEffect(() => {
    if (!leaving) return;
    const done = () => setLeaving((current) => (current?.token === leaving.token ? null : current));
    const outgoing = paneElements.current.get(leaving.key);
    const incoming = activeKey === null ? undefined : paneElements.current.get(activeKey);
    if (reduced || !outgoing || typeof outgoing.animate !== "function") {
      done();
      return;
    }

    let kind = leaving.mode;
    let transformOrigin: string | null = null;
    if (kind === "zoom") {
      const box = rootRef.current?.getBoundingClientRect();
      if (legalOrigin(leaving.origin) && box && box.width > 0 && box.height > 0) transformOrigin = `${leaving.origin.x - box.left}px ${leaving.origin.y - box.top}px`;
      else kind = "peer";
    }

    const animations: Animation[] = [];
    if (kind === "zoom" && incoming && transformOrigin) {
      incoming.style.transformOrigin = transformOrigin;
      const options = { duration: MOTION_TOKENS.move, easing: MOTION_TOKENS.easeOut };
      animations.push(outgoing.animate([{ opacity: 1 }, { opacity: 0 }], { ...options, fill: "forwards" }));
      animations.push(
        incoming.animate(
          [
            { opacity: 0.12, transform: "scale(0.055)" },
            { opacity: 1, transform: "scale(1)" },
          ],
          options,
        ),
      );
    } else {
      const options = { duration: MOTION_TOKENS.peer, easing: "linear" };
      animations.push(outgoing.animate([{ opacity: 1 }, { opacity: 0 }], { ...options, fill: "forwards" }));
      if (incoming) animations.push(incoming.animate([{ opacity: 0 }, { opacity: 1 }], options));
    }

    let live = true;
    void Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
      if (live) done();
    });
    return () => {
      live = false;
      for (const animation of animations) animation.cancel();
      incoming?.style.removeProperty("transform-origin");
    };
  }, [leaving, reduced, activeKey]);

  const entries: (CrossfadePane & { layer: "active" | "leaving" | "hidden" })[] = panes.map((pane) => ({
    ...pane,
    layer: pane.key === activeKey ? "active" : leaving?.key === pane.key ? "leaving" : "hidden",
  }));
  if (leaving && !panes.some((pane) => pane.key === leaving.key)) entries.push({ key: leaving.key, node: leaving.node, layer: "leaving" });

  return (
    <div {...rest} ref={rootRef} className={`hu-crossfade ${className}`.trim()} data-transition={leaving ? leaving.mode : undefined}>
      {entries.map(({ key, node, layer, restoreFocus }) => (
        <div
          key={key}
          ref={(element) => {
            if (element) paneElements.current.set(key, element);
            else paneElements.current.delete(key);
          }}
          className={`hu-crossfade-pane ${paneClassName}`.trim()}
          data-pane={key}
          data-layer={layer}
          hidden={layer === "hidden"}
          inert={layer !== "active"}
          aria-hidden={layer === "leaving" ? true : undefined}
          onFocusCapture={
            restoreFocus && parentActive && layer === "active"
              ? (event) => {
                  if (event.target instanceof HTMLElement && event.currentTarget.contains(event.target)) lastFocus.current.set(key, event.target);
                }
              : undefined
          }
        >
          <CrossfadePaneActive.Provider value={parentActive && layer === "active"}>{node}</CrossfadePaneActive.Provider>
        </div>
      ))}
    </div>
  );
}
