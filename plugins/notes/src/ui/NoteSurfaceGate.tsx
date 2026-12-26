import { Button } from "@huhu/ui";
import { Suspense, useLayoutEffect, useState, type ReactNode } from "react";
import type { notesFeature } from "./notes-feature-intent.js";

/** Each surface has a stable feature. Share successful loads and prefetches,
 * but keep failure and retry local to the mounted document or inspector. */
export function NoteSurfaceGate<T>({
  feature,
  label,
  children,
  fallback,
}: {
  feature: ReturnType<typeof notesFeature<{ default: T }>>;
  label: string;
  children(surface: T): ReactNode;
  fallback: ReactNode;
}) {
  const [module, setModule] = useState(feature.peek);
  const [failed, setFailed] = useState(false);
  useLayoutEffect(() => {
    if (module || failed) return;
    let current = true;
    void feature.load().then(
      (loaded) => {
        if (current) setModule(loaded);
      },
      () => {
        if (current) setFailed(true);
      },
    );
    return () => {
      current = false;
    };
  }, [feature, module, failed]);
  if (failed)
    return (
      <div role="alert">
        <p>无法加载{label}。</p>
        <Button onClick={() => setFailed(false)}>重试加载{label}</Button>
      </div>
    );
  if (!module) return fallback;
  return <Suspense fallback={fallback}>{children(module.default)}</Suspense>;
}
