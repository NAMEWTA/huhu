import { Button, Dialog, DialogPresence, Field, FormDialog } from "@huhu/ui";
import type { ComponentProps, RefObject } from "react";
import type { MachineStatus } from "../shared/machines.js";
import type { Space } from "../shared/space.js";
import { activityLabels, agentActivity, type WorkbenchAgent } from "../shared/workbench-agents.js";
import { AssignSessionDialog } from "./AssignSessionDialog.js";
import { LaunchMenu } from "./LaunchMenu.js";
import { WorkbenchPalette } from "./WorkbenchPalette.js";
import type { WorkspaceSession } from "./WorkspaceCanvas.js";
import type { ClosePreview } from "./workspace-close.js";

export type SpaceFormDraft = {
  discovered?: { spaceId: string; agentId: string; root: string | null };
  id?: string;
  revision?: number;
  name: string;
  folder: string;
  machine?: MachineStatus;
};
type DeletePreview = { version: number; impact: ClosePreview };
type Assignment = Omit<ComponentProps<typeof AssignSessionDialog>, "presentation">;
type Launch = {
  instanceKey: string;
  props: Omit<ComponentProps<typeof LaunchMenu>, "presentation">;
};
type Palette = Omit<ComponentProps<typeof WorkbenchPalette>, "presentation">;
type Renaming = {
  name: string;
  onName(name: string): void;
  onSave(): void;
  onClose(): void;
};
type SpaceDeletion = {
  spaceDelete: Space | undefined;
  cancelDeleteSpace: RefObject<HTMLButtonElement | null>;
  resolveDeleteReturnFocus(): HTMLElement | null;
  deletePreview: DeletePreview | undefined;
  knownActive: boolean;
  canStopSpace: boolean | undefined;
  activeSpaceAgents: readonly WorkbenchAgent[];
  activeWithoutAgent: readonly WorkspaceSession[];
  hostMachines: readonly MachineStatus[];
  closeSpaceDelete(): void;
  previewSpaceStop(item: Space): Promise<void>;
  confirmSpaceDelete(item: Space, stop?: DeletePreview): Promise<void>;
  chooseAgent(agent: WorkbenchAgent, owner: Space): void;
};
type SpaceConfiguration = {
  spaceForm: SpaceFormDraft | null;
  formMachine: MachineStatus | undefined;
  engineHost: string;
  liveOwnerRoot: string | null | undefined;
  canPickDirectory(): boolean;
  pickDirectory(): void;
  updateSpaceFolder(folder: string): void;
  setSpaceName(draft: SpaceFormDraft, name: string): void;
  closeSpaceForm(): void;
  saveSpaceConfiguration(): Promise<void>;
};
type WorkspaceOverlayDialogsProps = {
  assignment: Assignment | undefined;
  deletion: SpaceDeletion;
  configuration: SpaceConfiguration;
  renaming: Renaming | undefined;
  launch: Launch | null;
  palette: Palette | null;
  spaceActionInvoker: RefObject<HTMLElement | null>;
  spaceError: string | null;
  isSavingSpace: boolean;
  focusPlacedPane(): void;
};

/** The six dialogs have one always-mounted presentation boundary. Business
 * state, writes and focus targets remain with the workspace owner. Each
 * DialogPresence still owns its own exit animation and retained render.
 */
export function WorkspaceOverlayDialogs({
  assignment,
  deletion: {
    spaceDelete,
    cancelDeleteSpace,
    resolveDeleteReturnFocus,
    deletePreview,
    knownActive,
    canStopSpace,
    activeSpaceAgents,
    activeWithoutAgent,
    hostMachines,
    closeSpaceDelete,
    previewSpaceStop,
    confirmSpaceDelete,
    chooseAgent,
  },
  configuration: {
    spaceForm,
    formMachine,
    engineHost,
    liveOwnerRoot,
    canPickDirectory,
    pickDirectory,
    updateSpaceFolder,
    setSpaceName,
    closeSpaceForm,
    saveSpaceConfiguration,
  },
  renaming,
  launch,
  palette,
  spaceActionInvoker,
  spaceError,
  isSavingSpace,
  focusPlacedPane,
}: WorkspaceOverlayDialogsProps) {
  return (
    <>
      <DialogPresence>
        {(presentation) => assignment && <AssignSessionDialog presentation={presentation} {...assignment} />}
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          spaceDelete ? (
            <Dialog
              {...presentation}
              compact
              title="删除工作空间配置"
              initialFocusRef={cancelDeleteSpace}
              returnFocusRef={spaceActionInvoker}
              resolveReturnFocus={resolveDeleteReturnFocus}
              error={spaceError}
              testId="space-delete-dialog"
              busy={isSavingSpace}
              onClose={closeSpaceDelete}
              actions={
                <>
                  <Button ref={cancelDeleteSpace} disabled={isSavingSpace} onClick={closeSpaceDelete}>
                    取消
                  </Button>
                  {knownActive && !deletePreview ? (
                    <Button loading={isSavingSpace} onClick={() => void previewSpaceStop(spaceDelete)}>
                      查看停止范围
                    </Button>
                  ) : (
                    <Button
                      variant="danger"
                      loading={isSavingSpace}
                      disabled={knownActive && !canStopSpace}
                      data-testid="space-delete-confirm"
                      onClick={() => void confirmSpaceDelete(spaceDelete, canStopSpace ? deletePreview : undefined)}
                    >
                      {canStopSpace ? "停止后删除配置" : "删除配置"}
                    </Button>
                  )}
                </>
              }
            >
              <p>
                {hostMachines.find(({ id }) => id === spaceDelete.machineId)?.name ?? "本机"} /{" "}
                <strong>{spaceDelete.name}</strong> · <code>{spaceDelete.root || "目录待绑定"}</code>
              </p>
              <p>{knownActive ? "请核对活动会话，然后选择如何停止。" : "删除配置会保留项目目录、文件和原生历史。"}</p>
              {knownActive ? (
                <ul className="homecli-close-impacts">
                  {activeSpaceAgents.map((agent) => (
                    <li key={agent.id}>
                      <strong>{agent.title}</strong> · {activityLabels[agentActivity(agent)]}
                      <Button
                        controlSize="compact"
                        disabled={isSavingSpace}
                        onClick={() => {
                          closeSpaceDelete();
                          chooseAgent(agent, spaceDelete);
                        }}
                      >
                        查看
                      </Button>
                    </li>
                  ))}
                  {activeWithoutAgent.map((session) => (
                    <li key={session.id}>
                      <strong>{session.name}</strong> · {session.state === "running" ? "运行中" : "待核对"}
                    </li>
                  ))}
                </ul>
              ) : null}
              {deletePreview ? (
                canStopSpace ? (
                  <p>
                    将结束{" "}
                    {deletePreview.impact.terminals
                      .filter(({ action }) => action === "terminate" || action === "stop-task")
                      .map(({ name }) => name)
                      .join("、")}
                    。
                  </p>
                ) : (
                  <p>这些会话需要从原会话或任务入口处理。</p>
                )
              ) : null}
            </Dialog>
          ) : null
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          spaceForm ? (
            <FormDialog
              {...presentation}
              title={spaceForm.discovered ? "保存为常用 Space" : spaceForm.id ? "编辑 Space" : "新建 Space"}
              dismissOnBackdrop={!spaceForm.id && !spaceForm.discovered}
              busy={isSavingSpace}
              compact
              returnFocusRef={spaceActionInvoker}
              error={spaceError}
              testId="space-dialog"
              onClose={closeSpaceForm}
              onSubmit={(event) => {
                event.preventDefault();
                void saveSpaceConfiguration();
              }}
              actions={(formId) => (
                <>
                  <Button disabled={isSavingSpace} onClick={closeSpaceForm}>
                    取消
                  </Button>
                  <Button
                    variant="primary"
                    disabled={
                      isSavingSpace ||
                      (spaceForm.machine && formMachine?.state !== "connected") ||
                      !spaceForm.name.trim() ||
                      !spaceForm.folder.trim()
                    }
                    data-testid="space-save"
                    type="submit"
                    form={formId}
                  >
                    {spaceForm.discovered ? "保存并打开" : spaceForm.id ? "保存修改" : "创建 Space"}
                  </Button>
                </>
              )}
              main={
                <div className="homecli-hc-machine-form">
                  <p className="homecli-space-location">
                    {spaceForm.machine
                      ? `${spaceForm.machine.name} · ${spaceForm.machine.target}`
                      : `本机 · ${engineHost}`}
                  </p>
                  {spaceForm.machine && formMachine?.state !== "connected" ? (
                    <p role="status">{formMachine?.why ?? "目标机未连接，请先重连。"}</p>
                  ) : null}
                  <Field label="工作目录">
                    <div className="row">
                      <input
                        aria-label="工作目录"
                        autoFocus
                        className="hu-flex-fill"
                        value={spaceForm.folder}
                        readOnly={!!spaceForm.discovered?.root}
                        placeholder="/home/you/projects/huhu"
                        onChange={(e) => updateSpaceFolder(e.target.value)}
                      />
                      {!spaceForm.machine && (!spaceForm.discovered || !liveOwnerRoot) && canPickDirectory() ? (
                        <Button onClick={pickDirectory}>选择…</Button>
                      ) : null}
                    </div>
                  </Field>
                  <Field label="工作空间名称">
                    <input
                      aria-label="工作空间名称"
                      value={spaceForm.name}
                      placeholder="例如：HUHU 开发"
                      onChange={(e) => setSpaceName(spaceForm, e.target.value)}
                    />
                  </Field>
                  <p className="hu-hint-text">
                    {spaceForm.discovered
                      ? "同目录的其他外部终端也会按归属规则显示。"
                      : spaceForm.id
                        ? "修改目录后，新会话将使用新目录。"
                        : "创建后即可在这个 Space 中启动会话。"}
                  </p>
                </div>
              }
            />
          ) : null
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          renaming ? (
            <Dialog
              {...presentation}
              title="重命名分栏"
              onClose={renaming.onClose}
              actions={
                <Button variant="primary" disabled={!renaming.name.trim()} onClick={renaming.onSave}>
                  保存
                </Button>
              }
            >
              <Field label="分栏名称">
                <input
                  aria-label="分栏名称"
                  autoFocus
                  value={renaming.name}
                  onChange={(event) => renaming.onName(event.currentTarget.value)}
                />
              </Field>
            </Dialog>
          ) : null
        }
      </DialogPresence>
      <DialogPresence afterClose={focusPlacedPane}>
        {(presentation) =>
          launch ? <LaunchMenu presentation={presentation} key={launch.instanceKey} {...launch.props} /> : null
        }
      </DialogPresence>
      <DialogPresence>
        {(presentation) =>
          palette ? <WorkbenchPalette presentation={presentation} key={palette.mode} {...palette} /> : null
        }
      </DialogPresence>
    </>
  );
}
