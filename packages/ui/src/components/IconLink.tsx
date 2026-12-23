import type { IconButtonProps } from "./ui.js";

interface NewTabIconLinkProps extends Pick<IconButtonProps, "icon" | "label" | "controlSize"> {
  href: string;
}

/** Keep browser navigation, context menus and keyboard activation on the native link. */
export function NewTabIconLink({ href, label, icon: Icon, controlSize }: NewTabIconLinkProps) {
  return (
    <a
      className="hu-icon-btn"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      title={label}
      data-control-size={controlSize}
    >
      <Icon className="hu-control-icon" aria-hidden />
    </a>
  );
}
