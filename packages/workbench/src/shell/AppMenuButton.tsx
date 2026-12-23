import { ActionMenu, type MenuAction } from "@huhu/ui";
import { ContentButton } from "@huhu/ui/controls";
import { useEffect, useRef, useState } from "react";
import { host } from "../settings/host.js";
import { BrandMark } from "./BrandMark.js";

/** Both brand targets invoke the host menu. Browsers only offer actions available in this workbench. */
export function AppMenuButton({ rail = false, items = [] }: { rail?: boolean; items?: readonly MenuAction[] }) {
  const menu = host()?.appMenu;
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!menu?.button) return;
    // Keep the editor selection for native Copy, Cut and Paste. Keyboard focus is unchanged.
    const button = trigger.current;
    const keepSelection = (event: MouseEvent) => event.preventDefault();
    button?.addEventListener("mousedown", keepSelection);
    return () => button?.removeEventListener("mousedown", keepSelection);
  }, [menu]);
  const brand = (
    <>
      <BrandMark className="shell-brand-mark" />
      {rail ? (
        <span className="shell-nav-label" aria-hidden>
          应用菜单
        </span>
      ) : (
        <span>huhu</span>
      )}
    </>
  );
  if (!menu?.button && !items.length) return brand;
  return (
    <>
      <ContentButton
        ref={trigger}
        data-brand-menu={rail ? "rail" : "title"}
        aria-label="Huhu 应用菜单"
        aria-haspopup="menu"
        aria-expanded={menu?.button ? undefined : open}
        data-testid={rail ? "rail-app-menu" : menu?.button ? "app-menu-button" : "workbench-menu"}
        onClick={(event) => {
          if (!menu?.button) {
            setOpen(!open);
            return;
          }
          const bounds = event.currentTarget.getBoundingClientRect();
          void menu.open(bounds.left, bounds.bottom);
        }}
      >
        {brand}
      </ContentButton>
      {!menu?.button && (
        <ActionMenu label="Huhu 应用菜单" anchor={trigger.current} open={open} onOpenChange={setOpen} items={items} />
      )}
    </>
  );
}
