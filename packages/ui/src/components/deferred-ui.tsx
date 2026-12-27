import { Button, EmptyState } from "./ui.js";
import { firstDialogField } from "./dialog-interaction.js";
import { canRestoreOverlayFocus } from "./host-ui.js";
import { useLayoutEffect, useState, type ComponentType, type ReactNode } from "react";

/** Cache immutable renderer code, never a mounted tree, endpoint, or business response. */
export function deferredUi<P extends object>(
  title: string,
  load: () => Promise<ComponentType<P>>,
  pendingView?: ReactNode,
) {
  let code: ComponentType<P> | undefined;
  let pending: Promise<ComponentType<P>> | undefined;
  function preload(): Promise<ComponentType<P>> {
    if (code) return Promise.resolve(code);
    return (pending ??= Promise.resolve()
      .then(load)
      .then((component) => {
        if (!component) throw new Error(`Missing renderer ${title}`);
        code = component;
        return component;
      })
      .catch((error: unknown) => {
        pending = undefined;
        throw error;
      }));
  }
  function DeferredView(props: P) {
    const [view, setView] = useState<{ component?: ComponentType<P>; error?: true }>(() =>
      code ? { component: code } : {},
    );
    const [attempt, setAttempt] = useState(0);
    useLayoutEffect(() => {
      let live = true;
      void preload().then(
        (component) => {
          if (live) setView((previous) => (previous.component === component ? previous : { component }));
        },
        () => {
          if (live) setView({ error: true });
        },
      );
      // Import itself is not abortable; a revoked/closed pane must not mount its late result.
      return () => {
        live = false;
      };
    }, [attempt]);
    if (view.component) {
      const Component = view.component;
      return <Component {...props} />;
    }
    if (view.error)
      return (
        <div role="status">
          <EmptyState
            title={`${title}加载失败`}
            action={
              <Button
                onClick={({ currentTarget }) => {
                  const dialog = currentTarget.closest("dialog");
                  if (dialog?.open && currentTarget === dialog.ownerDocument.activeElement) {
                    const field = firstDialogField(dialog);
                    if (canRestoreOverlayFocus(field)) field.focus({ preventScroll: true });
                  }
                  setView({});
                  setAttempt((value) => value + 1);
                }}
              >
                重试
              </Button>
            }
          />
        </div>
      );
    if (pendingView !== undefined) return pendingView;
    return (
      <p role="status" className="hu-hint-text">
        正在加载{title}…
      </p>
    );
  }
  return { component: DeferredView, preload };
}
