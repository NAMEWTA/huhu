import type { MenuAction } from "@huhu/ui";
import { ContentButton } from "@huhu/ui/controls";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { host, type WindowChromeState } from "../settings/host.js";
import { AppMenuButton } from "./AppMenuButton.js";

export function WindowTitleBar({
  onHome,
  navigation,
  vault,
  center,
  actions,
  menuItems,
}: {
  onHome?: () => void;
  navigation?: ReactNode;
  vault?: ReactNode;
  center?: ReactNode;
  actions?: ReactNode;
  menuItems?: readonly MenuAction[];
}) {
  const chrome = host()?.windowChrome;
  const [state, setState] = useState<WindowChromeState>();
  useEffect(() => {
    if (!chrome) return;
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
      className="shell-window-titlebar"
      data-testid="window-titlebar"
      data-platform={chrome?.platform}
      data-window-focused={state?.focused}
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
            {navigation}
            <div className="brand">
              <AppMenuButton items={menuItems ?? []} />
              {onHome && (
                <ContentButton onClick={onHome} aria-label="huhu workbench 首页">
                  <span className="shell-brand-suffix">workbench</span>
                </ContentButton>
              )}
            </div>
            {vault}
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
