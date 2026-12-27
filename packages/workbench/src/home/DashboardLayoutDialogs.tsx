import { type DashboardBoard, type DashboardRepairChange } from "@huhu/contracts";
import { FileInput, Button, Dialog } from "@huhu/ui";
import { orderPlacements } from "./dashboard-layout.js";
import type { useDashboard } from "./useDashboard.js";

type Instance = DashboardBoard["instances"][number];
type Controller = ReturnType<typeof useDashboard>;
const repairReasons: Record<DashboardRepairChange["reasons"][number], string> = {
  orphan: "移除未关联卡片的位置记录",
  missing: "为卡片补上位置",
  "size-reset": "恢复推荐尺寸",
  "position-clamped": "移回看板范围",
  collision: "避开其他卡片",
};

export function DashboardLayoutDialogs({
  state,
  byId,
  label,
  backupOpen,
  setBackupOpen,
  backupPicker,
  recovery,
  resetOpen,
  setResetOpen,
  resetDraft,
  definitionsReady,
}: {
  state: Controller;
  byId: ReadonlyMap<string, Instance>;
  label(instance: Instance): string;
  backupOpen: boolean;
  setBackupOpen(open: boolean): void;
  backupPicker: string;
  recovery: NonNullable<Controller["recovery"]> | null;
  resetOpen: boolean;
  setResetOpen(open: boolean): void;
  resetDraft(): void;
  definitionsReady: boolean;
}) {
  const view = state.snapshot.data;
  const editing = state.draft !== undefined;
  const locked = state.editLocked;
  const restoring = recovery?.intent.action === "restore";
  const list = (current: DashboardBoard) => {
    const instances = new Map(current.instances.map((item) => [item.instanceId, item]));
    return (
      <ul>
        {orderPlacements(current.layout).map((item) => (
          <li key={item.instanceId}>
            {label(instances.get(item.instanceId)!)} · 第 {item.x + 1} 列，第 {item.y + 1} 行 · {item.w} × {item.h}
          </li>
        ))}
      </ul>
    );
  };

  return (
    <>
      <Dialog
        open={backupOpen && (editing || view?.source === "invalid")}
        title="选择布局备份"
        onClose={() => setBackupOpen(false)}
      >
        <label htmlFor={backupPicker}>布局备份文件（JSON）</label>
        <FileInput
          id={backupPicker}
          accept="application/json,.json"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            if (!file) return;
            setBackupOpen(false);
            void state.previewBackup(file);
          }}
        />
      </Dialog>
      <Dialog
        open={state.recovery !== undefined}
        wide
        title={restoring ? "预览备份布局" : "预览布局修复"}
        onClose={state.closeRecovery}
        actions={
          <>
            <Button autoFocus disabled={state.busy} onClick={state.closeRecovery}>
              保留原样
            </Button>
            <Button
              variant="primary"
              loading={state.busy}
              disabled={locked || !state.recovery?.preview.writable}
              onClick={state.confirmRecovery}
            >
              {restoring ? "确认恢复" : "确认修复"}
            </Button>
          </>
        }
        busy={state.busy}
      >
        {recovery ? (
          <>
            <p>
              {editing && !state.writable
                ? state.saveBlock
                : recovery.preview.writable
                  ? restoring
                    ? "确认后会保存这份布局，并替换当前布局草稿。"
                    : "确认后将另存布局原件，再保存以下调整。"
                  : "当前资料库为只读，可以查看预计布局。"}
            </p>
            {recovery.preview.changes.length ? (
              <ul>
                {recovery.preview.changes.map((change) => {
                  const instance =
                    recovery.preview.board.instances.find(({ instanceId }) => instanceId === change.instanceId) ??
                    byId.get(change.instanceId);
                  return (
                    <li key={change.instanceId}>
                      <strong>{instance ? label(instance) : "已移除的卡片"}</strong> ·{" "}
                      {change.reasons.map((reason) => repairReasons[reason]).join("、")}
                      {change.after
                        ? `（第 ${change.after.x + 1} 列，第 ${change.after.y + 1} 行 · ${change.after.w} × ${change.after.h}）`
                        : null}
                    </li>
                  );
                })}
              </ul>
            ) : null}
            <h3>{restoring ? "备份中的布局" : "修复后的布局"}</h3>
            {list(recovery.preview.board)}
          </>
        ) : null}
      </Dialog>
      <Dialog
        open={resetOpen && editing}
        title="恢复默认布局"
        onClose={() => setResetOpen(false)}
        actions={
          <>
            <Button autoFocus onClick={() => setResetOpen(false)}>
              返回草稿
            </Button>
            <Button variant="primary" onClick={resetDraft} disabled={locked || !definitionsReady}>
              恢复草稿默认布局
            </Button>
          </>
        }
      >
        <p>当前草稿中的自定义卡片和布局将被替换。保存布局后才会提交变更。</p>
      </Dialog>
      <Dialog
        open={Boolean(state.latest && state.draft)}
        wide
        title="对照最新布局"
        description="保留草稿后，下一次保存会提交当前草稿的完整布局。"
        onClose={state.closeCompare}
        actions={
          <>
            <Button onClick={state.closeCompare}>返回草稿</Button>
            <Button disabled={!state.writable} onClick={() => state.resolveCompare(true)}>
              采用最新布局
            </Button>
            <Button
              variant="primary"
              disabled={locked || !state.latest?.writable}
              onClick={() => state.resolveCompare(false)}
            >
              以此版本为基准保留草稿
            </Button>
          </>
        }
      >
        {state.latest && !state.writable && <p role="status">{state.saveBlock}</p>}
        {state.latest && state.draft ? (
          <div className="hu-dashboard-compare">
            <section>
              <h3>最新布局</h3>
              {list(state.latest.board)}
            </section>
            <section>
              <h3>当前草稿</h3>
              {list(state.draft.board)}
            </section>
          </div>
        ) : null}
      </Dialog>
      <Dialog
        open={Boolean(state.leaving)}
        title={state.leaving?.request.reason === "window" ? "关闭窗口前处理看板草稿" : "离开前处理看板草稿"}
        onClose={() => void state.chooseLeave("stay")}
        actions={
          <>
            <Button disabled={state.busy} onClick={() => void state.chooseLeave("stay")}>
              继续编辑
            </Button>
            <Button disabled={state.busy} onClick={() => void state.chooseLeave("discard")}>
              放弃并离开
            </Button>
            <Button
              variant="primary"
              disabled={!state.canSave}
              data-testid="home-dashboard-save-leave"
              onClick={() => void state.chooseLeave("save")}
            >
              保存并离开
            </Button>
          </>
        }
      >
        <p>{state.busy ? "正在保存布局…" : (state.saveBlock ?? "当前资料库的布局还未保存。")}</p>
      </Dialog>
    </>
  );
}
