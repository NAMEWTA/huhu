import type { LucideIcon } from "lucide-react";
import type { IconButtonProps } from "./ui.js";

interface NewTabIconLinkProps extends Pick<IconButtonProps, "icon" | "label" | "size" | "controlSize"> {
  href: string;
}

/** Keep browser navigation, context menus and keyboard activation on the native link. */
export function NewTabIconLink({ href, label, icon: Icon, size, controlSize }: NewTabIconLinkProps) {
  return (
    <a className="hu-icon-btn" href={href} target="_blank" rel="noopener noreferrer" aria-label={label} title={label} data-control-size={controlSize}>
      <Icon {...(size === undefined ? { className: "hu-control-icon" } : { size })} aria-hidden />
    </a>
  );
}
