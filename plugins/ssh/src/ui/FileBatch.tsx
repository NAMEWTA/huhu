import { Button } from "@huhu/ui";
import { useEngine } from "@huhu/workbench";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import type { FileEntry, FileSession } from "../shared/files.js";
import type { TransferBatchRequest } from "../shared/transfers.js";

type Side = "local" | "remote";
type DragSelection = { side: Side; directory: string; names: string[] };
type HandleEvent = PointerEvent<HTMLSpanElement>;
type FileDrag = {
  owner: object;
  handle: HTMLSpanElement;
  pointerId: number;
  x: number;
  y: number;
  active: boolean;
  from: DragSelection;
  destination: string;
  listeners: AbortController;
};
export type FileBatchSelection = {
  names: string[];
  disabled: boolean;
  canDrag?: boolean;
  toggle: (name: string) => void;
  /** 表头全选框：用给定名称整体替换当前选择。 */
  setAll: (names: string[]) => void;
  clear?: () => void;
  handle?: (name: string) => {
    onPointerDown: (event: HandleEvent) => void;
    onPointerMove: (event: HandleEvent) => void;
    onPointerUp: (event: HandleEvent) => void;
  };
};
const dragThreshold = 4;
const opposite = (from: Side) => (from === "local" ? "remote" : "local");
const Context = createContext<{
  owner: object;
  isCurrent(): boolean;
  locations: Partial<Record<Side, string>>;
  showDirectory: (side: Side, directory: string) => void;
  over: Side | undefined;
  press: (from: DragSelection, event: HandleEvent) => void;
  move: (event: HandleEvent) => void;
  release: (event: HandleEvent) => void;
  cancel: () => void;
  submit: (from: DragSelection) => void;
  report: (message: string) => void;
  busy: boolean;
} | null>(null);

export function FileBatchProvider({ session, children }: { session: FileSession; children: ReactNode }) {
  const engine = useEngine();
  const owner = useMemo(
    () => ({}),
    [
      engine,
      engine.connectionGeneration,
      engine.vaultId,
      session.fileSessionId,
      session.connectionId,
      session.hostId,
      session.host,
      session.port,
      session.user,
      session.state,
    ],
  );
  const live = useRef<object | null>(null);
  const inFlight = useRef<object | null>(null);
  const [directories, setDirectories] = useState<{ owner: object; locations: Partial<Record<Side, string>> }>({
    owner,
    locations: {},
  });
  const locations = directories.owner === owner ? directories.locations : {};
  const [status, setStatus] = useState<{ owner: object; busy: boolean; note: string; error: string }>({
    owner,
    busy: false,
    note: "",
    error: "",
  });
  const { busy, note, error } = status.owner === owner ? status : { busy: false, note: "", error: "" };
  const columns = useRef<HTMLDivElement>(null);
  const drag = useRef<FileDrag>(undefined);
  const [highlight, setHighlight] = useState<{ owner: object; side: Side | undefined }>();
  const over = highlight?.owner === owner ? highlight.side : undefined;
  const retireDrag = useCallback((expected: object) => {
    const current = drag.current;
    if (!current || current.owner !== expected) return;
    drag.current = undefined;
    current.listeners.abort();
    if (current.handle.hasPointerCapture(current.pointerId)) current.handle.releasePointerCapture(current.pointerId);
  }, []);
  useLayoutEffect(() => {
    live.current = owner;
    return () => {
      if (live.current === owner) live.current = null;
      retireDrag(owner);
    };
  }, [owner, retireDrag]);
  const isCurrent = () => live.current === owner;
  const showDirectory = useCallback(
    (side: Side, directory: string) => {
      if (live.current !== owner) return;
      const current = drag.current;
      if (
        current?.owner === owner &&
        (current.from.side === side ? current.from.directory !== directory : current.destination !== directory)
      ) {
        retireDrag(owner);
        setHighlight((previous) => (previous?.owner === owner ? undefined : previous));
      }
      setDirectories((previous) => {
        if (live.current !== owner) return previous;
        const locations = previous.owner === owner ? previous.locations : {};
        return previous.owner === owner && locations[side] === directory
          ? previous
          : { owner, locations: { ...locations, [side]: directory } };
      });
    },
    [owner, retireDrag],
  );
  function publish(next: Partial<{ busy: boolean; note: string; error: string }>) {
    if (!isCurrent()) return;
    setStatus((previous) =>
      live.current !== owner
        ? previous
        : {
            owner,
            busy: false,
            note: "",
            error: "",
            ...(previous.owner === owner ? previous : {}),
            ...next,
          },
    );
  }
  function submit(from: DragSelection) {
    const destination = locations[opposite(from.side)];
    if (
      !isCurrent() ||
      inFlight.current === owner ||
      !destination ||
      !from.names.length ||
      locations[from.side] !== from.directory ||
      busy ||
      session.state !== "ready"
    )
      return;
    const endpoint = (side: Side, path: string): TransferBatchRequest["source"] =>
      side === "local" ? { kind: side, path } : { kind: side, path, fileSessionId: session.fileSessionId };
    inFlight.current = owner;
    publish({ busy: true, note: "", error: "" });
    void engine
      .call(
        "ssh.transfers.startBatch",
        {
          source: endpoint(from.side, from.directory),
          target: endpoint(opposite(from.side), destination),
          names: from.names,
          localFileSessionId: session.fileSessionId,
        } satisfies TransferBatchRequest,
        { write: true },
      )
      .then(
        () => publish({ note: "已加入传输中心，目录和文件分别核对" }),
        (error: unknown) => publish({ error: error instanceof Error ? error.message : String(error) }),
      )
      .finally(() => {
        if (inFlight.current === owner) {
          inFlight.current = null;
          publish({ busy: false });
        }
      });
  }

  function clearDrag() {
    retireDrag(owner);
    if (isCurrent()) setHighlight(undefined);
  }

  function press(from: DragSelection, event: HandleEvent) {
    const destination = locations[opposite(from.side)];
    if (
      !isCurrent() ||
      !destination ||
      locations[from.side] !== from.directory ||
      !event.isPrimary ||
      event.button !== 0 ||
      drag.current
    )
      return;
    const { currentTarget: handle, pointerId } = event;
    const doc = handle.ownerDocument;
    handle.setPointerCapture(pointerId);
    const listeners = new AbortController();
    drag.current = {
      owner,
      handle,
      pointerId,
      x: event.clientX,
      y: event.clientY,
      active: false,
      from,
      destination,
      listeners,
    };
    const options = { capture: true, signal: listeners.signal };
    // A removed handle can lose capture at the document instead of the handle.
    function cancelPointer(event: globalThis.PointerEvent) {
      if (event.pointerId === pointerId && (event.target === handle || event.target === doc)) clearDrag();
    }
    doc.addEventListener("lostpointercapture", cancelPointer, options);
    doc.addEventListener("pointercancel", cancelPointer, options);
    doc.addEventListener(
      "keydown",
      (event) => {
        if (event.key === "Escape") clearDrag();
      },
      options,
    );
  }

  function matchingDrag(event: HandleEvent) {
    const current = drag.current;
    return isCurrent() &&
      current?.owner === owner &&
      current.pointerId === event.pointerId &&
      current.handle === event.currentTarget
      ? current
      : undefined;
  }

  function dropSide(event: HandleEvent, from: Side) {
    const target = event.currentTarget.ownerDocument
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>("[data-file-batch-side]");
    const side = opposite(from);
    if (
      target &&
      target.parentElement === columns.current &&
      target.dataset.fileBatchSide === side &&
      target.dataset.fileBatchReady === "true"
    )
      return side;
  }

  function move(event: HandleEvent) {
    const current = matchingDrag(event);
    if (!current) return;
    if (!current.active && Math.hypot(event.clientX - current.x, event.clientY - current.y) < dragThreshold) return;
    current.active = true;
    setHighlight({ owner, side: dropSide(event, current.from.side) });
  }

  function release(event: HandleEvent) {
    const current = matchingDrag(event);
    if (!current) return;
    const accepted =
      event.button === 0 &&
      current.active &&
      locations[current.from.side] === current.from.directory &&
      locations[opposite(current.from.side)] === current.destination &&
      dropSide(event, current.from.side);
    clearDrag();
    if (accepted) submit(current.from);
  }

  return (
    <Context.Provider
      value={{
        owner,
        isCurrent,
        locations,
        showDirectory,
        over,
        press,
        move,
        release,
        cancel: clearDrag,
        submit,
        report: (error) => publish({ error }),
        busy,
      }}
    >
      {note && <p role="status">{note}</p>}
      {error && <p role="alert">{error}</p>}
      <div className="ssh-file-columns" ref={columns}>
        {children}
      </div>
    </Context.Provider>
  );
}

const emptyNames: string[] = [];
function selectableMembership(entries: readonly FileEntry[]) {
  let names: Set<string> | undefined;
  return (name: string) => {
    if (!names) {
      names = new Set();
      for (const entry of entries) if (entry.type === "dir" || entry.type === "file") names.add(entry.name);
    }
    return names.has(name);
  };
}
export function useFileBatch(side: Side, directory: string, entries: FileEntry[], disabled: boolean) {
  const batch = useContext(Context);
  const owner = batch?.owner;
  const update = batch?.showDirectory;
  const [selection, setSelection] = useState<{ owner: object | undefined; directory: string; names: string[] }>({
    owner,
    directory,
    names: emptyNames,
  });
  useEffect(() => {
    update?.(side, directory);
  }, [side, directory, update]);
  const visible = useMemo(() => selectableMembership(entries), [entries]);
  const names = useMemo(
    () =>
      selection.owner === owner && selection.directory === directory && selection.names.length
        ? selection.names.filter(visible)
        : emptyNames,
    [selection, owner, directory, visible],
  );
  if (!batch) return {};
  const select = (next: string[]) => {
    if (batch.isCurrent()) setSelection({ owner, directory, names: next });
  };
  const blocked =
    disabled || !directory || batch.locations[side] !== directory || !batch.locations[opposite(side)] || batch.busy;
  return {
    controls: (
      <Button
        controlSize="compact"
        disabled={blocked || !names.length}
        onClick={() => batch.submit({ side, directory, names })}
      >
        {side === "local" ? "上传所选项目" : "下载所选项目"}
      </Button>
    ),
    selection: {
      names,
      disabled: disabled || batch.busy,
      canDrag: !blocked,
      toggle: (name: string) =>
        select(names.includes(name) ? names.filter((entry) => entry !== name) : [...names, name]),
      setAll: select,
      clear: () => select(emptyNames),
      handle: (file: string) => ({
        onPointerDown: (event: HandleEvent) => {
          if (blocked || !visible(file)) return;
          batch.press({ side, directory, names: names.includes(file) ? names : [file] }, event);
        },
        onPointerMove: (event: HandleEvent) => (blocked ? batch.cancel() : batch.move(event)),
        onPointerUp: (event: HandleEvent) => (blocked ? batch.cancel() : batch.release(event)),
      }),
    } satisfies FileBatchSelection,
    drop: {
      "data-file-batch-side": side,
      "data-file-batch-ready": !blocked,
      "data-file-batch-over": batch.over === side,
      onDragOver(event: DragEvent) {
        if (event.dataTransfer.types.includes("Files")) event.preventDefault();
      },
      onDrop(event: DragEvent) {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        batch.report("系统拖入无法提供可绑定的本机路径，请先选择本机目录，再勾选或拖动表格项目");
      },
    },
  };
}
