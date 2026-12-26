import type { RichEditorPort } from "@huhu/editor/rich";
import { IconButton, Segmented, Select } from "@huhu/ui";
import {
  ChevronRight,
  MessageSquarePlus,
  Download,
  MoreHorizontal,
  PanelRight,
  Redo2,
  Search,
  Star,
  Undo2,
} from "lucide-react";
import type { NoteMenuAction } from "./NoteContextMenu.js";
import { n } from "./i18n.js";
import type { RefObject } from "react";

/** 视图模式：富文本（实时预览）/ 源码 / 阅读；三者共用同一份 Y.Text 与同一个会话。 */
export type Mode = "live" | "source" | "preview";
const MODES: Mode[] = ["live", "preview", "source"];
export interface NoteToolbarProps {
  path: string;
  favorite: boolean;
  inspectorOpen: boolean;
  inspectorId: string;
  onToggleInspector(trigger: HTMLButtonElement): void;
  onToggleFavorite(): void;
  onMenu(anchor: HTMLElement, actions: readonly NoteMenuAction[]): void;
  onAddComment: (() => void) | undefined;
}
export function NoteDocumentToolbar({
  props,
  mode,
  changeMode,
  editor,
  currentText,
  readOnly,
  canUndo,
  canRedo,
}: {
  props: NoteToolbarProps;
  mode: Mode;
  changeMode(next: Mode): void;
  editor: RefObject<RichEditorPort | null>;
  currentText(): string;
  readOnly: boolean;
  canUndo: boolean;
  canRedo: boolean;
}) {
  const { path } = props;
  const find = () => editor.current?.openFind?.();
  const folder = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "根目录";
  const filename = path.split("/").at(-1) ?? path;
  const reading = mode === "preview";
  const undo = () => editor.current?.undo();
  const redo = () => editor.current?.redo();
  const exportMarkdown = () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([currentText()], { type: "text/markdown" }));
    link.download = filename;
    const url = link.href;
    try {
      link.click();
    } finally {
      // The browser can start consuming the download after the click returns.
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    }
  };
  const undoDisabled = readOnly || !canUndo || reading;
  const redoDisabled = readOnly || !canRedo || reading;
  const secondaryActions = [
    { label: "查找文字", run: find },
    {
      label: "选择附件",
      disabled: readOnly || reading || mode === "source",
      run: () => editor.current?.pickAttachment?.(),
    },
    { label: n.undoEdit, disabled: undoDisabled, run: undo },
    { label: n.redoEdit, disabled: redoDisabled, run: redo },
    { label: n.exportMd, run: exportMarkdown },
  ];

  return (
    <div className="notes-document-toolbar" data-testid="note-toolbar">
      <div className="row hu-flex-fill">
        <span className="notes-breadcrumb" title={folder}>
          {folder}
        </span>
        <ChevronRight size={12} aria-hidden />
        <span className="notes-filename" title={path}>
          {filename}
        </span>
      </div>
      <div className="row notes-toolbar-optional">
        {/* 格式化由 OK 编辑器自带的气泡菜单与 `/` 命令提供（design §3.4）；这里只保留撤销 / 重做 */}
        <IconButton icon={Search} label="查找文字" onClick={find} />
        <IconButton icon={Undo2} label={n.undoEdit} disabled={undoDisabled} onClick={undo} />
        <IconButton icon={Redo2} label={n.redoEdit} disabled={redoDisabled} onClick={redo} />
        <IconButton icon={Download} label={n.exportMd} onClick={exportMarkdown} />
      </div>
      <div className="notes-toolbar-modes">
        <Segmented<Mode>
          label="编辑模式"
          value={mode}
          onChange={changeMode}
          options={MODES.map((m) => ({ value: m, label: n.modes[m] }))}
        />
      </div>
      <div className="notes-toolbar-mode-select">
        <Select
          controlSize="compact"
          aria-label="编辑模式"
          title={n.modes[mode]}
          value={mode}
          onChange={(event) => changeMode(event.currentTarget.value as Mode)}
        >
          {MODES.map((option) => (
            <option key={option} value={option}>
              {option === "live" ? n.compactLiveMode : n.modes[option]}
            </option>
          ))}
        </Select>
      </div>
      <IconButton
        icon={MessageSquarePlus}
        label={n.addComment}
        disabled={reading || readOnly || !props.onAddComment}
        onClick={props.onAddComment}
      />
      <IconButton
        icon={Star}
        label={props.favorite ? n.unstar : n.star}
        aria-pressed={props.favorite}
        onClick={props.onToggleFavorite}
      />
      <IconButton
        icon={PanelRight}
        label={n.inspector}
        aria-expanded={props.inspectorOpen}
        aria-controls={props.inspectorOpen ? props.inspectorId : undefined}
        onClick={(event) => props.onToggleInspector(event.currentTarget)}
      />
      <IconButton
        icon={MoreHorizontal}
        label={n.noteActions}
        aria-haspopup="menu"
        onClick={(e) => (e.stopPropagation(), props.onMenu(e.currentTarget, secondaryActions))}
      />
    </div>
  );
}
