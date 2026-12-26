import { Root as PortalRoot, Portal } from "@radix-ui/react-popover";
import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { restoreOverlayFocus } from "./host-ui.js";

/**
 * Only the portal target changes layout. React retains one subtree and keeps
 * managing its own children. Never expose docked content via a closed dialog.
 */
export function DockedDrawerContent({
  dock,
  children,
}: {
  dock: RefObject<HTMLElement | null> | null;
  children: ReactNode;
}) {
  const slot = useRef<HTMLDivElement>(null);
  const [host, setHost] = useState<HTMLDivElement>();
  const initialDock = useRef(dock);

  useLayoutEffect(() => {
    const target = initialDock.current?.current ?? slot.current!;
    const node = target.ownerDocument.createElement("div");
    node.style.display = "contents";
    target.append(node);
    setHost(node);
    return () => node.remove();
  }, []);

  useLayoutEffect(() => {
    const target = dock?.current ?? slot.current;
    if (!target || !host || target === host.parentElement) return;
    const focused = host.ownerDocument.activeElement;
    if (target.isConnected && host.isConnected && "moveBefore" in target && typeof target.moveBefore === "function") {
      target.moveBefore(host, null);
    } else {
      // Older Web engines lose focus on insertion. Keep the same portal target.
      target.insertBefore(host, null);
    }
    if (dock && focused instanceof HTMLElement && host.contains(focused)) {
      // The parent exits the native modal layer in its layout effect.
      queueMicrotask(() => {
        if (host.parentElement === target && host.contains(focused)) restoreOverlayFocus(focused);
      });
    }
  }, [dock, host]);

  return (
    <>
      <div ref={slot} style={{ display: "contents" }} />
      {host && (
        <PortalRoot open>
          <Portal container={host} forceMount>
            <div style={{ display: "contents" }}>{children}</div>
          </Portal>
        </PortalRoot>
      )}
    </>
  );
}
