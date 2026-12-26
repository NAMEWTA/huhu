import { IconButton, type MenuAction } from "@huhu/ui";
import { House } from "lucide-react";
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { host, type WindowChromeState } from "../settings/host.js";
import { AppMenuButton } from "./AppMenuButton.js";

export function WindowTitleBar({
  onHome,
  navigation,
  tabs,
  vault,
  center,
  actions,
  menuItems,
}: {
  onHome?: () => void;
  navigation?: ReactNode;
  tabs?: ReactNode;
  vault?: ReactNode;
  center?: ReactNode;
  actions?: ReactNode;
  menuItems?: readonly MenuAction[];
}) {
  const chrome = host()?.windowChrome;
  const title = useRef<HTMLElement>(null);
  const [webFocused, setWebFocused] = useState(false);
  const [state, setState] = useState<WindowChromeState>();
  useLayoutEffect(() => {
    if (!chrome) {
      const doc = title.current?.ownerDocument;
      const view = doc?.defaultView;
      if (!doc || !view) return;
      const update = () => setWebFocused(!doc.hidden && doc.hasFocus());
      view.addEventListener("focus", update);
      view.addEventListener("blur", update);
      doc.addEventListener("visibilitychange", update);
      update();
      return () => {
        view.removeEventListener("focus", update);
        view.removeEventListener("blur", update);
        doc.removeEventListener("visibilitychange", update);
      };
    }
    let current = true;
    let receivedChange = false;
    const off = chrome.onChange((next) => {
      receivedChange = true;
      if (current) setState(next);
    });
    void chrome.state().then(
      (first) => {
        if (current && !receivedChange) setState(first);
      },
      () => undefined,
    );
    return () => {
      current = false;
      off();
    };
  }, [chrome]);

  return (
    <header
      ref={title}
      className="shell-window-titlebar"
      data-testid="window-titlebar"
      data-platform={chrome?.platform}
      data-workbench={tabs ? "" : undefined}
      data-window-focused={chrome ? state?.focused : webFocused}
      data-window-maximized={state?.maximized}
      data-window-fullscreen={state?.fullScreen}
      style={
        chrome
          ? ({
              "--shell-window-height": `${chrome.height}px`,
              "--shell-title-fallback-left": `${chrome.fallback.left}px`,
              "--shell-title-fallback-right": `${chrome.fallback.right}px`,
            } as CSSProperties)
          : undefined
      }
    >
      <div className="shell-window-titlebar-content" data-control-toolbar data-centered={center ? "" : undefined}>
        <div className="shell-window-titlebar-start">
          <div className="shell-window-titlebar-controls">
            <div className="brand">
              {navigation}
              <AppMenuButton items={menuItems ?? []} />
            </div>
            {tabs ? (
              <div className="shell-title-docs">
                {onHome && <IconButton icon={House} label="huhu workbench 首页" title="返回工作台" onClick={onHome} />}
                {vault}
                {tabs}
              </div>
            ) : (
              vault
            )}
          </div>
          <div className="shell-window-titlebar-drag" aria-hidden="true" />
        </div>
        {center && <div className="shell-window-titlebar-center">{center}</div>}
        <div className="shell-window-titlebar-drag" aria-hidden="true" />
        {actions && <div className="shell-window-titlebar-controls">{actions}</div>}
      </div>
    </header>
  );
}
