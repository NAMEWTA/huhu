import type { DragEndEvent } from '@dnd-kit/core';
import type { ComponentProps, RefObject } from 'react';
import type { AddPropertyRow, FrontmatterRow } from '@/components/FrontmatterRow';
import type { ReadonlyRow } from '@/components/ReadonlyPropertyRows';

// The host can derive managed keys from its persisted source using the same
// reader as the editable snapshot, without loading that reader for plain text.
export type PropertyKeys = readonly string[] |
  ((read: typeof import('./property-document').readFmRegionWithError) => readonly string[]);

type EditableRow = Omit<ComponentProps<typeof FrontmatterRow>, 'actionSlot'>;
type ReadonlyRowProps = ComponentProps<typeof ReadonlyRow>;
type DraftRow = ComponentProps<typeof AddPropertyRow>;

export interface ReadonlyPropertyRowsProps {
  rows: readonly ({ id: string } & ReadonlyRowProps)[];
}

export interface PropertyRowsProps {
  panelRef: RefObject<HTMLDivElement | null>;
  focusRowId: string | null;
  focusOrigin: Element | null;
  sortableIds: string[];
  onDragEnd: (event: DragEndEvent) => void;
  rows: readonly ({ id: string; readonly: true; props: ReadonlyRowProps } |
    { id: string; readonly: false; props: EditableRow })[];
  drafts: readonly { id: string; props: DraftRow }[];
  cancelPendingDrafts: (origin: Element | null) => void;
  canAutoFocus?: () => boolean;
}
