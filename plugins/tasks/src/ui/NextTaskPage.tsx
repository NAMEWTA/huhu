import type { TaskDto } from "@huhu/contracts";
import { Button, IconButton, VirtualRowGroups, useStableRowGroups, type VirtualRowGroup } from "@huhu/ui";
import { SlidersHorizontal } from "lucide-react";
import { memo, useMemo, useRef } from "react";
import { NextDetailSelection, TaskGroup, TaskRow, type RowContext, type RowData } from "./TaskRows.js";
import { type NextSection } from "./task-lists.js";
import { t } from "./i18n.js";
import { Content, EmptyNote, type FoldState, type ListStatus } from "./TaskPages.js";

const TONE = { overdue: "danger", today: "warn" } as const;

export function NextHeaderActions({
  filters,
  onOpen,
}: {
  filters: readonly { id: string; label: string; remove(): void }[];
  onOpen(): void;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <>
      <IconButton
        ref={trigger}
        icon={SlidersHorizontal}
        label={t.filter.open}
        aria-haspopup="dialog"
        data-active={filters.length ? "" : undefined}
        active={filters.length > 0}
        data-testid="task-filter-open"
        onClick={onOpen}
      />
      {filters.map(({ id, label, remove }) => (
        <Button
          key={id}
          controlSize="compact"
          layout="chip"
          active
          aria-label={`移除筛选 ${label}`}
          onClick={() => {
            remove();
            trigger.current?.focus({ preventScroll: true });
          }}
        >
          {label} ×
        </Button>
      ))}
    </>
  );
}

interface NextRowProps {
  tasks: readonly TaskDto[];
  data: RowData;
  selectedId: string | null;
  fresh: ReadonlySet<string>;
}

const NextBatch = memo(function NextBatch({
  tasks,
  data,
  selectedId,
  fresh,
  start,
  end,
  batchKey,
}: NextRowProps & { batchKey: number } & Pick<VirtualRowGroup, "start" | "end">) {
  const ctx: RowContext = { ...data, selectedId };
  return (
    <>
      {tasks.slice(start, end).map((task, offset) => (
        <TaskRow
          key={task.id}
          task={task}
          ctx={ctx}
          showChain
          fresh={fresh.has(task.id)}
          batchKey={batchKey}
          position={start + offset + 1}
          setSize={tasks.length}
        />
      ))}
    </>
  );
});

function NextRows({ tasks, data, selectedId, fresh }: NextRowProps) {
  // Each pinned neighbour is a whole mounted group. Small groups keep keyboard
  // neighbours available without laying out dozens of offscreen rows on resize.
  const batches = useStableRowGroups(tasks, 2, 2);

  // Only expandable chains can reference a selection outside their own batch.
  const chainBatches = useMemo(() => {
    const keys = new Set<number>();
    for (const { key, start, end } of batches) {
      if (tasks.slice(start, end).some(data.hasFollowing)) keys.add(key);
    }
    return keys;
  }, [batches, tasks, data.hasFollowing]);
  const selectedIndex = selectedId === null ? -1 : tasks.findIndex(({ id }) => id === selectedId);
  const windowed = tasks.length > 80;
  const renderBatch = ({ key, start, end }: VirtualRowGroup) => (
    <NextDetailSelection.Provider value={chainBatches.has(key) ? selectedId : null}>
      <NextBatch
        batchKey={key}
        tasks={tasks}
        data={data}
        selectedId={selectedIndex >= start && selectedIndex < end ? selectedId : null}
        fresh={fresh}
        start={start}
        end={end}
      />
    </NextDetailSelection.Provider>
  );
  return (
    <VirtualRowGroups
      scrollSelector=".tasks-scroll"
      rowSelector=".tasks-row"
      headingSelector="h2"
      rowGap={1}
      estimatedRowHeight={58}
      groupClassName="tasks-next-row-batch"
      batches={batches}
      selectedIndex={selectedIndex}
      windowed={windowed}
      renderBatch={renderBatch}
    />
  );
}

export function NextBody({
  sections,
  counts,
  data,
  selectedId,
  fresh,
  folds,
  filtered,
  status,
  onClearFilter,
}: {
  sections: NextSection[];
  counts: ReadonlyMap<NextSection["group"], number>;
  data: RowData;
  selectedId: string | null;
  fresh: ReadonlySet<string>;
  folds: FoldState;
  filtered: boolean;
  status: ListStatus;
  onClearFilter(): void;
}) {
  return (
    <Content status={status}>
      {sections.length === 0 ? (
        <EmptyNote
          text={filtered ? t.nextEmptyFiltered : t.nextEmpty}
          action={
            filtered ? (
              <Button variant="ghost" controlSize="compact" data-testid="task-filter-clear" onClick={onClearFilter}>
                {t.seeAll}
              </Button>
            ) : null
          }
        />
      ) : (
        sections.map(({ group, tasks }) => (
          <TaskGroup
            key={group}
            id={group}
            label={t.groups[group]}
            count={counts.get(group) ?? 0}
            size={tasks.length}
            collapsed={folds.isCollapsed(`next-${group}`)}
            onToggle={() => folds.toggle(`next-${group}`)}
            {...(group in TONE && { tone: TONE[group as keyof typeof TONE] })}
          >
            <NextRows tasks={tasks} data={data} selectedId={selectedId} fresh={fresh} />
          </TaskGroup>
        ))
      )}
    </Content>
  );
}
