import {
  closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors,
} from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { PropertyCommentButton } from '@/comments/PropertyCommentButton';
import { AddPropertyRow, FrontmatterRow } from '@/components/FrontmatterRow';
import { ReadonlyRow } from '@/components/ReadonlyPropertyRows';
import type { PropertyRowsProps } from '@/components/property-rows-contract';
import { PropertyAddFooter } from '@/components/PropertyAddFooter';

export function PropertyPanelRows({
  rows, drafts, sortableIds, onDragEnd, addButton, canAutoFocus,
}: PropertyRowsProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  return (
    <>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={sortableIds} strategy={verticalListSortingStrategy}>
          {rows.map((row) => row.readonly
            ? <ReadonlyRow key={row.id} {...row.props} />
            : <FrontmatterRow key={row.id} {...row.props} actionSlot={<PropertyCommentButton propertyKey={row.props.keyName} />} />)}
        </SortableContext>
      </DndContext>
      {drafts.length > 0 ? (
        <div className="ml-(--prop-drag-gutter)">
          {drafts.map(({ id, props }) => <AddPropertyRow key={id} {...props} canAutoFocus={canAutoFocus} />)}
        </div>
      ) : (
        <PropertyAddFooter>{addButton}</PropertyAddFooter>
      )}
    </>
  );
}
