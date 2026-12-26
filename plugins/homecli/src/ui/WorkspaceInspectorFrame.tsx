import { AdjustableSeparator, ChoiceSegmented } from "@huhu/ui";
import { FileText, FolderOpen, GitBranch } from "lucide-react";
import type { ReactNode, RefObject } from "react";
import { WorkbenchAuxiliary, WorkbenchToolGroup } from "./WorkbenchPalette.js";
import { spaceViews, type AuxiliaryView, type CountedTool } from "./workspace-inspector-layout.js";

type Props = {
  id: string;
  overlay: boolean;
  inspector: number;
  maxInspector: number;
  onResize(value: number): void;
  graphShown: boolean;
  aux: AuxiliaryView | null;
  reviewOpen: boolean;
  showReview: boolean;
  bodyRef: RefObject<HTMLDivElement | null>;
  scrollMemory: { key: string; positions: Map<string, number> };
  onClose(): void;
  onEscape: (() => void) | undefined;
  actions: ReactNode;
  toolsDisabled: boolean;
  canReviewPane: boolean;
  selectTool(value: AuxiliaryView | null): void;
  setShowReview(value: boolean): void;
  countFor(tool: CountedTool): number | undefined;
  toolContent: ReactNode;
  reviewContent: ReactNode;
  graphContent: ReactNode;
};

/** Rendering owner for the inspector, without reading or granting any workspace capability. */
export function WorkspaceInspectorFrame({
  id,
  overlay,
  inspector,
  maxInspector,
  onResize,
  graphShown,
  aux,
  reviewOpen,
  showReview,
  bodyRef,
  scrollMemory,
  onClose,
  onEscape,
  actions,
  toolsDisabled,
  canReviewPane,
  selectTool,
  setShowReview,
  countFor,
  toolContent,
  reviewContent,
  graphContent,
}: Props) {
  return (
    <div id={id} className="homecli-inspector" role={overlay ? "dialog" : "region"} aria-label="工作区工具">
      {!overlay && (
        <AdjustableSeparator
          variant="pane"
          label="调整工作区工具宽度"
          controls={id}
          value={inspector}
          min={220}
          max={maxInspector}
          step={16}
          edge="end"
          onChange={onResize}
          onReset={() => onResize(310)}
        />
      )}
      <WorkbenchAuxiliary
        hidden={graphShown}
        title={aux === "history" ? "会话历史" : aux === "files" ? "文件" : aux === "changes" ? "变更" : "预览与审查"}
        regionLabel={aux === "files" ? "工作区文件" : aux === "changes" ? "工作区变更" : undefined}
        panelLabel={spaceViews.find(({ id }) => id === aux)?.label}
        bodyRef={bodyRef}
        scrollMemory={scrollMemory}
        onClose={onClose}
        onEscape={onEscape}
        actions={actions}
      >
        <ChoiceSegmented
          appearance="underline"
          label="工作区工具"
          items={[...spaceViews, ...(reviewOpen ? [{ id: "review", label: "审阅", icon: FileText }] : [])]}
          value={aux ?? "review"}
          onChange={(id) => {
            setShowReview(id === "review");
            selectTool(id === "review" ? null : (id as AuxiliaryView));
          }}
        />
        <div hidden={aux === "history" && !reviewOpen}>
          <WorkbenchToolGroup
            icon={FolderOpen}
            label="工作区文件"
            count={aux === "files" ? countFor("files") : undefined}
            expanded={aux === "files"}
            onToggle={!toolsDisabled ? () => selectTool(aux === "files" ? null : "files") : undefined}
          >
            {aux === "files" && toolContent}
          </WorkbenchToolGroup>
          <WorkbenchToolGroup
            icon={GitBranch}
            label="Git 变更"
            count={aux === "changes" ? countFor("changes") : undefined}
            expanded={aux === "changes"}
            onToggle={!toolsDisabled ? () => selectTool(aux === "changes" ? null : "changes") : undefined}
          >
            {aux === "changes" && toolContent}
          </WorkbenchToolGroup>
          <WorkbenchToolGroup
            icon={FileText}
            label="预览与审查"
            count={reviewOpen ? countFor("review") : undefined}
            expanded={reviewOpen}
            onToggle={canReviewPane ? () => setShowReview(!showReview) : undefined}
          >
            {reviewContent}
          </WorkbenchToolGroup>
        </div>
        {aux === "history" && toolContent}
      </WorkbenchAuxiliary>
      {graphContent}
    </div>
  );
}
