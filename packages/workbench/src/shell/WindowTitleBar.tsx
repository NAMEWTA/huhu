import { ContentButton } from "@huhu/ui/controls";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { host, type WindowChromeState } from "../settings/host.js";
import { AppMenuButton } from "./AppMenuButton.js";
import { BrandMark } from "./BrandMark.js";

export function WindowTitleBar({ onHome, navigation, center, actions }: { onHome?: () => void; /** 左上角的工作台导航按钮。 */ navigation?: ReactNode; center?: ReactNode; actions?: ReactNode }) {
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

  const brand = (
    <>
      <BrandMark className="shell-brand-mark" />
      <span>
        huhu<span className="shell-brand-suffix">workbench</span>
      </span>
    </>
  );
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
      <div className="shell-window-titlebar-content" data-control-toolbar>
        <div className="shell-window-titlebar-controls">
          {navigation}
          <AppMenuButton />
          <div className="brand">
            {onHome ? (
              <ContentButton onClick={onHome} aria-label="huhu workbench 首页">
                {brand}
              </ContentButton>
            ) : (
              brand
            )}
          </div>
        </div>
        <div className="shell-window-titlebar-drag" aria-hidden="true" />
        {center}
        <div className="shell-window-titlebar-drag" aria-hidden="true" />
        {actions && <div className="shell-window-titlebar-controls">{actions}</div>}
      </div>
    </header>
  );
}
