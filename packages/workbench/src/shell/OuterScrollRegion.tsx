import type { ReactNode, Ref } from "react";
import "./outer-scroll.css";

/** The focusable area reaches the workspace edge; only its reading column is capped. */
export function OuterScrollRegion({
  label,
  children,
  scrollRef,
  bodyClassName,
}: {
  label: string;
  children: ReactNode;
  scrollRef?: Ref<HTMLDivElement>;
  bodyClassName?: string;
}) {
  const body = "hu-page-gutter shell-outer-scroll-body";
  return (
    <div ref={scrollRef} className="hu-scroll shell-outer-scroll" role="region" aria-label={label} tabIndex={0}>
      <div className={bodyClassName ? body + " " + bodyClassName : body}>{children}</div>
    </div>
  );
}
