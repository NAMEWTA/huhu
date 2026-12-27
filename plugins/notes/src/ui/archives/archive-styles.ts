import { withViewStyles } from "@huhu/ui/view-styles";
import type { notesFeature } from "../notes-feature-intent.js";
import { a } from "./i18n.js";

export function withNotesStyles<M extends object>(assets: ReturnType<typeof notesFeature<M>>, failure: string) {
  const styles = withViewStyles(assets.load, failure);
  const ready = () => styles.settled() && assets.ready();
  return {
    ready,
    peek: () => (ready() ? assets.peek() : undefined),
    load: styles.load,
  };
}

export function withArchiveStyles<M extends object>(assets: ReturnType<typeof notesFeature<M>>) {
  return withNotesStyles(assets, a.stylesFailed);
}
