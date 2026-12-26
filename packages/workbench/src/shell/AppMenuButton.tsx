import { ActionMenu, type MenuAction } from "@huhu/ui";
import { ContentButton } from "@huhu/ui/controls";
import { useEffect, useRef, useState } from "react";
import { host } from "../settings/host.js";
import { BrandMark } from "./BrandMark.js";

/** Keep native editing commands bound to the editor selection. */
export function AppMenuButton({ items = [] }: { items?: readonly MenuAction[] }) {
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
      <span>huhu</span>
    </>
  );
  if (!menu?.button && !items.length) return brand;
  return (
    <>
      <ContentButton
        ref={trigger}
        data-brand-menu="title"
        aria-label="Huhu 应用菜单"
        aria-haspopup="menu"
        aria-expanded={menu?.button ? undefined : open}
        data-testid={menu?.button ? "app-menu-button" : "workbench-menu"}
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
