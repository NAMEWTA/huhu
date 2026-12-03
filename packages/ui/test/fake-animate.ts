export interface FakeAnimation {
  target: Element;
  frames: Keyframe[];
  options: KeyframeAnimationOptions;
  state: "running" | "finished" | "cancelled";
  /** Resolves on the next microtask, as a real animation is ready once its first frame is committed. */
  ready: Promise<unknown>;
  finished: Promise<unknown>;
  finish(): void;
  cancel(): void;
}

/** jsdom has no Web Animations. Every animation stays running until a test settles it. */
export function installFakeAnimate(): FakeAnimation[] {
  const log: FakeAnimation[] = [];
  Object.defineProperty(Element.prototype, "animate", {
    configurable: true,
    writable: true,
    value(this: Element, frames: Keyframe[], options: KeyframeAnimationOptions) {
      let settle!: (ok: boolean) => void;
      const finished = new Promise<unknown>((resolve, reject) => {
        settle = (ok) => (ok ? resolve(undefined) : reject(new DOMException("cancelled", "AbortError")));
      });
      finished.catch(() => undefined);
      const animation: FakeAnimation = {
        target: this,
        frames,
        options,
        state: "running",
        ready: Promise.resolve(undefined),
        finished,
        finish() {
          if (animation.state !== "running") return;
          animation.state = "finished";
          settle(true);
        },
        cancel() {
          if (animation.state !== "running") return;
          animation.state = "cancelled";
          settle(false);
        },
      };
      log.push(animation);
      return animation;
    },
  });
  return log;
}

export function removeFakeAnimate() {
  delete (Element.prototype as { animate?: unknown }).animate;
}
