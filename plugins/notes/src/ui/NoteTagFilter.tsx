import { ContentButton } from "@huhu/ui/controls";
import { Hash } from "lucide-react";
import { memo } from "react";
import { n } from "./i18n.js";

export interface TagFilterProps {
  tags: { tag: string; count: number }[];
  tag: string | null;
  onTag(t: string | null): void;
}

// The full tag view remains explicit. In the file view the same exact tag
// controls are mounted only while the anchored panel is open.
export const TagFilter = memo(function TagFilter(p: TagFilterProps & { focusCurrent?: boolean }) {
  return (
    <div className="notes-tag-cloud" role="group" aria-label="按标签筛选文件">
      <ContentButton
        variant="chip"
        tone={p.tag === null ? "accent" : undefined}
        aria-pressed={p.tag === null}
        data-popover-focus={p.focusCurrent && p.tag === null ? "" : undefined}
        onClick={() => p.onTag(null)}
      >
        {n.allTags}
      </ContentButton>
      {p.tags.map(({ tag, count }) => (
        <ContentButton
          key={tag}
          variant="chip"
          tone={p.tag === tag ? "accent" : undefined}
          aria-pressed={p.tag === tag}
          data-popover-focus={p.focusCurrent && p.tag === tag ? "" : undefined}
          onClick={() => p.onTag(tag)}
          title={`${tag} · ${count} 篇`}
        >
          <Hash size={12} aria-hidden />
          <span>{tag}</span>
        </ContentButton>
      ))}
    </div>
  );
});
