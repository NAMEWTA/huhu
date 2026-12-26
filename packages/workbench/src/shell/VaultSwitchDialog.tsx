import type { Settings } from "@huhu/contracts";
import { Button, Dialog, Field } from "@huhu/ui";
import { Download } from "lucide-react";
import { createContext, useCallback, useEffect, useRef, useState } from "react";
import { useCapability, useEngine, useOptionalEngine } from "../engine-client/react.js";
import { host, type VaultHostState } from "../settings/host.js";
import { collectDirtyDocs, settleDirtyDocs } from "../state/flushers.js";
import { pendingDemoTarget, saveDemoAs, type VaultDestination } from "./save-demo.js";
import type { ExitApproval } from "../state/exit-participants.js";

interface VaultSwitchProps {
  open: boolean;
  approval: ExitApproval | null;
  writingRef?: { current: boolean };
  target?: VaultDestination;
  onClose(): void;
  onVaultChange(vault: VaultHostState): void;
}

type BackupPolicy = { required: boolean; pendingOperations: boolean } | { error: string } | null;

const noBackup = { required: false, pendingOperations: false };
export const VaultSwitchContext = createContext<(() => void) | null>(null);

export function VaultSwitchDialog(props: VaultSwitchProps) {
  return useOptionalEngine() ? <ConnectedVaultSwitch {...props} /> : <VaultSwitch {...props} policy={noBackup} />;
}

function ConnectedVaultSwitch(props: VaultSwitchProps) {
  const settings = useCapability<Settings>("settings.get", {}, { enabled: props.open });
  const pending = useCapability<{ opId: string }[]>("vault.pendingOperations", {}, { enabled: props.open });
  const pendingOperations = Boolean(pending.data?.length);
  const failure = settings.error ?? pending.error;
  const policy: BackupPolicy = failure
    ? { error: `无法检查备份要求：${failure.message}` }
    : settings.data && pending.data
      ? { required: settings.data.storage.promptBackupBeforeClose || pendingOperations, pendingOperations }
      : null;
  return <VaultSwitch {...props} policy={policy} />;
}

function VaultSwitch({
  open,
  approval,
  writingRef,
  onClose,
  onVaultChange,
  target,
  policy,
}: VaultSwitchProps & { policy: BackupPolicy }) {
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [check, setCheck] = useState<{ path: string | undefined; labels: string[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const localWriting = useRef(false);
  const writing = writingRef ?? localWriting;
  const attempted = useRef(false);
  const engine = useOptionalEngine();
  const demoSource = target?.demoSource;
  const rechecking = !!demoSource && pendingDemoTarget(engine) === target?.path;
  const path = target?.path;
  useEffect(() => {
    let active = true;
    setCheck(null);
    setError(null);
    setConfirmed(false);
    attempted.current = false;
    if (open) {
      // 先让本次渲染的编辑器完成注册，再读取未保存文档。
      void Promise.resolve()
        .then(collectDirtyDocs)
        .then(
          (docs) => {
            if (active) setCheck({ path, labels: docs.map(({ label }) => label) });
          },
          (cause: unknown) => {
            if (active) setError(cause instanceof Error ? cause.message : String(cause));
          },
        );
    }
    return () => {
      active = false;
    };
  }, [open, path]);

  const go = useCallback(
    async (mode: "save" | "draft", automatic = false) => {
      const vault = host()?.vault;
      if (!vault || writing.current) return;
      if (!approval?.current()) {
        setError("离场许可已失效，请取消并重新发起切换。当前编辑仍保留。");
        return;
      }
      writing.current = true;
      setBusy(true);
      setError(null);
      try {
        if (automatic) {
          const docs = await collectDirtyDocs();
          if (docs.length) {
            setCheck({ path, labels: docs.map(({ label }) => label) });
            return;
          }
        } else {
          const lost = await settleDirtyDocs(mode);
          if (lost.length) {
            setError(`无法保存或保留这些文档的草稿，已取消切换：${lost.join("、")}`);
            return;
          }
        }
        // Recording or settling other editors/backup can await user input.
        // Check the exact original attempt immediately before the Vault action.
        if (!approval.current()) {
          setError("离场许可已失效，请取消并重新发起切换。当前编辑仍保留。");
          return;
        }
        const result =
          path && demoSource
            ? await saveDemoAs(engine, vault, approval, demoSource, path)
            : path
              ? await vault.open(path)
              : null;
        if (!path) await vault.close();
        const next = await vault.state();
        if (result && !result.ok) {
          if (next.path) setError(result.message);
          else onVaultChange({ ...next, error: result.message });
        } else onVaultChange(next);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : String(cause));
      } finally {
        writing.current = false;
        setBusy(false);
      }
    },
    [approval, onVaultChange, path, demoSource, engine, writing],
  );

  const labels = check?.path === path ? check?.labels : undefined;
  const dirty = Boolean(labels?.length);
  const backup = policy && "required" in policy ? policy : null;
  const policyError = policy && "error" in policy ? policy.error : null;
  useEffect(() => {
    if (!open || demoSource || attempted.current || !labels || dirty || backup?.required !== false) return;
    attempted.current = true;
    void go("save", true);
  }, [open, demoSource, labels, dirty, backup?.required, go]);

  const canSwitch = Boolean(labels && backup && (!backup.required || confirmed));
  return (
    <Dialog
      open={open && Boolean(demoSource || dirty || backup?.required || error || policyError)}
      title={demoSource ? "另存为正式资料库" : target ? `切换到 ${target.name}` : "切换资料库"}
      description={
        demoSource
          ? "将已保存的资料、附件和模块凭据复制到空文件夹，保留原示例副本。请在操作完成前保持窗口打开。"
          : dirty
            ? "以下文档有未保存的修改，选择如何处理后再切换。"
            : target
              ? "关闭当前资料库并打开所选文件夹。"
              : "关闭当前资料库并回到启动页。"
      }
      busy={busy}
      onClose={onClose}
      testId="svault-switch-dialog"
      error={error || policyError}
      actions={
        <>
          <Button disabled={busy} onClick={onClose}>
            取消
          </Button>
          {dirty ? (
            <>
              {!demoSource && (
                <Button
                  disabled={!canSwitch || busy}
                  data-testid="svault-switch-draft"
                  onClick={() => void go("draft")}
                >
                  保留草稿并切换
                </Button>
              )}
              <Button
                variant="primary"
                loading={busy}
                disabled={!canSwitch}
                data-testid="svault-switch-save"
                onClick={() => void go("save")}
              >
                {demoSource ? "全部保存并另存" : "全部保存并切换"}
              </Button>
            </>
          ) : (
            <Button
              variant="primary"
              loading={busy}
              disabled={!canSwitch}
              data-testid="svault-switch-confirm"
              onClick={() => void go("save")}
            >
              {rechecking ? "核对原请求" : demoSource ? "另存并打开" : target ? "切换" : "关闭并切换"}
            </Button>
          )}
        </>
      }
    >
      {demoSource && <p className="shell-demo-location">{path}</p>}
      {dirty ? (
        <ul data-testid="svault-dirty-list">
          {labels?.map((label) => (
            <li key={label}>{label}</li>
          ))}
        </ul>
      ) : null}
      {backup?.required ? (
        <BackupExport
          key={path}
          open={open}
          pendingOperations={backup.pendingOperations}
          onConfirmed={setConfirmed}
          onError={setError}
          setBusy={setBusy}
          busy={busy}
        />
      ) : null}
    </Dialog>
  );
}

/** 关闭前的备份必须基于当前 Vault，下一次切换重新导出并确认。 */
function BackupExport({
  open,
  pendingOperations,
  onConfirmed,
  onError,
  busy,
  setBusy,
}: {
  open: boolean;
  pendingOperations: boolean;
  onConfirmed(confirmed: boolean): void;
  onError(error: string | null): void;
  busy: boolean;
  setBusy(busy: boolean): void;
}) {
  const engine = useEngine();
  const [dest, setDest] = useState("");
  const [exported, setExported] = useState<{ path: string; sha256: string } | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const updateConfirmation = (value: boolean) => {
    setConfirmed(value);
    onConfirmed(value);
  };
  useEffect(() => {
    if (open) {
      setExported(null);
      setConfirmed(false);
    }
  }, [open]);
  const doExport = async () => {
    setBusy(true);
    onError(null);
    try {
      setExported(
        await engine.call<{ path: string; sha256: string }>(
          "vault.exportPackage",
          { dest: dest.trim(), includeAttachments: true },
          { write: true },
        ),
      );
      updateConfirmation(false);
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section data-testid="svault-backup" className="hu-callout">
      <div style={{ display: "grid", gap: 10, minWidth: 0, width: "100%" }}>
        <strong>先保存可读的数据包</strong>
        <p className="hu-hint-text">
          {pendingOperations
            ? "有未完成的操作（见 设置 → 数据与存储 → 索引与恢复），关闭前请先导出数据包。"
            : "你开启了“关闭前提示导出数据包”。"}
          备份包含模块凭据，请保存到受信任的位置。导出后确认文件可用，再继续。
        </p>
        <Field label="保存到">
          <div className="row">
            <input
              aria-label="数据包保存到"
              data-testid="svault-backup-path"
              value={dest}
              placeholder="/…/HUHU-备份.zip"
              onChange={(e) => setDest(e.target.value)}
            />
            {host()?.pickSavePath ? (
              <Button
                onClick={() =>
                  void host()
                    ?.pickSavePath(`HUHU-${new Date().toISOString().slice(0, 10)}.zip`)
                    .then((p) => p && setDest(p))
                }
              >
                选择…
              </Button>
            ) : null}
            <Button
              icon={Download}
              disabled={busy || !dest.trim()}
              data-testid="svault-backup-export"
              onClick={() => void doExport()}
            >
              {exported ? "重新导出最新内容" : "导出数据包"}
            </Button>
          </div>
        </Field>
        {exported ? (
          <p role="status" className="hu-hint-text" data-testid="svault-backup-done">
            已导出：{exported.path}（SHA-256 {exported.sha256.slice(0, 12)}…）
          </p>
        ) : null}
        <label className="row">
          <input
            type="checkbox"
            aria-label="我已确认备份文件可用"
            data-testid="svault-backup-confirm"
            disabled={!exported}
            checked={confirmed}
            onChange={(e) => updateConfirmation(e.target.checked)}
          />
          <span>我已确认备份文件可用</span>
        </label>
      </div>
    </section>
  );
}
