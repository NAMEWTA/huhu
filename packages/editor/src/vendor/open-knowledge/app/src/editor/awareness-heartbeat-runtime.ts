import { AwarenessHeartbeat, type HeartbeatTicker } from './awareness-heartbeat';

// Huhu's LocalDocProvider has no remote peers. Awareness already renews the
// local clock. Compensate only when a suspended view becomes usable again.
class ResumeTicker implements HeartbeatTicker {
  private lifetime: AbortController | null = null;

  start(onTick: () => void): void {
    if (typeof document === 'undefined' || this.lifetime !== null) return;
    const resume = () => {
      if (document.visibilityState === 'visible') onTick();
    };
    this.lifetime = new AbortController();
    const { signal } = this.lifetime;
    document.addEventListener('visibilitychange', resume, { signal });
    window.addEventListener('pageshow', resume, { signal });
    window.addEventListener('focus', resume, { signal });
  }

  stop(): void {
    this.lifetime?.abort();
    this.lifetime = null;
  }
}

let singleton: AwarenessHeartbeat | null = null;

export function getAwarenessHeartbeat(): AwarenessHeartbeat {
  if (singleton === null) singleton = new AwarenessHeartbeat(new ResumeTicker());
  return singleton;
}

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    singleton?.stop();
    singleton = null;
  });
}
