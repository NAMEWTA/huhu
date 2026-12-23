import * as React from "react";
import { MOTION_TOKENS, useMotionPolicy } from "./motion.js";

/** 局部同级面板可淡入淡出。会改变外层布局的导航直接切到目标面板。 */
export type CrossfadeMode = "peer" | "instant";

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
  paneClassName?: string;
  /** Optional vertical distance for a peer transition (CSS pixels). */
  peerOffset?: number;
}

interface Leaving {
  key: string;
  node: React.ReactNode;
  token: number;
}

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
export function CrossfadeSwitch({
  activeKey,
  panes,
  mode = "peer",
  className = "",
  paneClassName = "",
  peerOffset = 0,
  ...rest
}: CrossfadeSwitchProps) {
  const { reduced } = useMotionPolicy();
  const parentActive = useCrossfadePaneActive();
  const [tracked, setTracked] = React.useState(activeKey);
  const [seq, setSeq] = React.useState(0);
  const [leaving, setLeaving] = React.useState<Leaving | null>(null);
  const committed = React.useRef(panes);
  const paneElements = React.useRef(new Map<string, HTMLDivElement>());
  const lastFocus = React.useRef(new Map<string, HTMLElement>());
  const running = React.useRef<{ animations: Animation[]; participants: Set<HTMLDivElement> } | null>(null);
  const cancelRun = () => {
    const current = running.current;
    running.current = null;
    for (const animation of current?.animations ?? []) animation.cancel();
  };

  // A change of intent is derived while rendering so the first painted frame already has both layers.
  if (tracked !== activeKey) {
    setTracked(activeKey);
    const previous =
      mode === "instant" || tracked === null ? undefined : committed.current.find((pane) => pane.key === tracked);
    if (previous && !reduced) {
      setSeq(seq + 1);
      setLeaving({ key: previous.key, node: previous.node, token: seq + 1 });
    } else if (leaving) {
      setLeaving(null);
    }
  }

  React.useLayoutEffect(() => {
    committed.current = panes;
    for (const [key, target] of lastFocus.current) {
      if (!panes.some((pane) => pane.key === key) || !paneElements.current.get(key)?.contains(target))
        lastFocus.current.delete(key);
    }
  });

  React.useLayoutEffect(() => {
    if (!parentActive || activeKey === null) return;
    const target = lastFocus.current.get(activeKey);
    if (!target || target.closest("[inert], [hidden], :disabled")) return;
    const { activeElement, body, documentElement } = target.ownerDocument;
    // A tab button, dialog or deep link may already have put focus at its destination.
    if (
      activeElement &&
      activeElement !== body &&
      activeElement !== documentElement &&
      !activeElement.closest("[inert]")
    )
      return;
    target.focus({ preventScroll: true });
  }, [activeKey, parentActive]);

  React.useLayoutEffect(() => () => cancelRun(), []);

  React.useLayoutEffect(() => {
    const outgoing = leaving ? paneElements.current.get(leaving.key) : undefined;
    const incoming = activeKey === null ? undefined : paneElements.current.get(activeKey);
    const sample = (pane: HTMLDivElement | undefined) => {
      if (!pane || !running.current?.participants.has(pane)) return null;
      const { opacity, transform } = getComputedStyle(pane);
      if (opacity === "") return null;
      return { opacity, transform: transform || "none" };
    };
    const fromOutgoing = sample(outgoing);
    const fromIncoming = sample(incoming);
    cancelRun();
    if (!leaving) return;
    const done = () => setLeaving((current) => (current?.token === leaving.token ? null : current));
    if (reduced || !parentActive || !outgoing || typeof outgoing.animate !== "function") {
      done();
      return;
    }

    const options = { duration: MOTION_TOKENS.peer, easing: MOTION_TOKENS.easeOut };
    const incomingTransform = peerOffset ? `translateY(${peerOffset}px)` : undefined;
    const outgoingTransform = peerOffset ? `translateY(${-peerOffset}px)` : undefined;
    const outgoingStart = fromOutgoing ?? (outgoingTransform ? { opacity: 1, transform: "none" } : { opacity: 1 });
    const outgoingEnd = outgoingTransform
      ? { opacity: 0, transform: outgoingTransform }
      : fromOutgoing
        ? { opacity: 0, transform: fromOutgoing.transform }
        : { opacity: 0 };
    const animations = [outgoing.animate([outgoingStart, outgoingEnd], { ...options, fill: "forwards" })];
    const participants = new Set([outgoing]);
    if (incoming && typeof incoming.animate === "function") {
      const start = fromIncoming ?? (incomingTransform ? { opacity: 0, transform: incomingTransform } : { opacity: 0 });
      const end = incomingTransform || fromIncoming ? { opacity: 1, transform: "none" } : { opacity: 1 };
      animations.push(incoming.animate([start, end], options));
      participants.add(incoming);
    }
    const next = { animations, participants };
    running.current = next;
    void Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
      if (running.current === next) done();
    });
  }, [leaving, reduced, activeKey, parentActive, peerOffset]);

  const entries: (CrossfadePane & { layer: "active" | "leaving" | "hidden" })[] = panes.map((pane) => ({
    ...pane,
    layer: pane.key === activeKey ? "active" : leaving?.key === pane.key ? "leaving" : "hidden",
  }));
  if (leaving && !panes.some((pane) => pane.key === leaving.key))
    entries.push({ key: leaving.key, node: leaving.node, layer: "leaving" });

  return (
    <div {...rest} className={`hu-crossfade ${className}`.trim()} data-transition={leaving ? "peer" : undefined}>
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
                  if (event.target instanceof HTMLElement && event.currentTarget.contains(event.target))
                    lastFocus.current.set(key, event.target);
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
