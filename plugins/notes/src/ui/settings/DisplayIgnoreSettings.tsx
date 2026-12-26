import { DisplayRulePreferences, type DisplayRuleWrite, type VaultIndexSnapshot } from "@huhu/contracts";
import { Button, Field, SettingsGroup } from "@huhu/ui";
import { queryKey, useCapability, useEngine, useDiscoveredCapabilities, useQueryClient } from "@huhu/workbench";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { compileDisplayIgnore, normalizeDisplayIgnore } from "../../shared/display-ignore.js";
import { displayHidden } from "../explorer/displayRules.js";

type Sample = { path: string; type: "file" | "dir" };
type Edit = { base: DisplayRulePreferences; draft: string };
type Props = {
  readAccess?: "pending" | "unavailable" | "granted";
  latest: DisplayRulePreferences | undefined;
  canWrite: boolean;
  readError: boolean;
  samples: readonly Sample[];
  previewUnavailable: boolean;
  onSave(input: DisplayRuleWrite): Promise<DisplayRulePreferences>;
  onReload(): unknown;
};
const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Settings owns its draft, not the tree. Incoming reads cannot silently replace
 * an edited draft; only cancel/rebase or a confirmed successful save may do so. */
export function DisplayIgnoreEditor({
  readAccess = "granted",
  latest,
  canWrite,
  readError,
  samples,
  previewUnavailable,
  onSave,
  onReload,
}: Props) {
  const [edit, setEdit] = useState<Edit | undefined>(() => latest && { base: latest, draft: latest.displayIgnore });
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const live = useRef<Props["latest"]>(latest);
  useLayoutEffect(() => {
    live.current = canWrite && !readError ? latest : undefined;
    return () => {
      live.current = undefined;
    };
  }, [canWrite, readError, latest]);
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    if (!latest) return;
    setEdit((current) =>
      !current || current.draft === current.base.displayIgnore
        ? { base: latest, draft: latest.displayIgnore }
        : current,
    );
  }, [latest]);
  const draft = edit?.draft ?? "";
  const dirty = !!edit && edit.draft !== edit.base.displayIgnore;
  const conflict = dirty && !!latest && edit?.base.version !== latest.version;
  const compiled = useMemo(() => {
    try {
      return { matcher: compileDisplayIgnore(draft), error: null };
    } catch (e) {
      return { matcher: undefined, error: errorText(e) };
    }
  }, [draft]);
  const preview = useMemo(() => {
    if (!compiled.matcher || previewUnavailable) return undefined;
    const hidden = displayHidden(compiled.matcher);
    const matched = samples.filter((x) => hidden(x.path, x.type));
    return { total: samples.length, hidden: matched.length, examples: matched.slice(0, 8) };
  }, [compiled.matcher, previewUnavailable, samples]);
  const canSave = !!edit && !!latest && dirty && !conflict && !compiled.error && !readError && canWrite && !saving;
  const cancel = () => {
    if (!busy.current && latest) {
      setEdit({ base: latest, draft: latest.displayIgnore });
      setMessage(null);
    }
  };
  const submit = async () => {
    if (!canSave || !edit || !compiled.matcher || busy.current) return;
    busy.current = true;
    setSaving(true);
    setMessage(null);
    try {
      const result = await onSave({
        kind: "displayRules",
        displayIgnore: compiled.matcher.text,
        expectedVersion: edit.base.version,
      });
      if (live.current && (live.current.version === edit.base.version || live.current.version === result.version))
        setEdit({ base: result, draft: result.displayIgnore });
    } catch (e) {
      if (!live.current) return;
      setMessage(errorText(e));
      // Read the authoritative revision, but never replace unsaved text.
      void onReload();
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };
  if (readAccess !== "granted")
    return readAccess === "pending" ? (
      <p role="status">正在读取规则…</p>
    ) : (
      <p role="alert">
        无法读取已保存规则。<Button onClick={() => void onReload()}>重试读取</Button>
      </p>
    );
  return (
    <div className="hu-settings-stack" data-testid="notes-display-rules">
      <SettingsGroup title="文件显示忽略规则（.notesshowignore）">
        <div className="hu-form-body">
          <p>
            只影响知识库的文件资源管理器，不删除文件、不改变已开文档、搜索、链接、Git 或访问权限。每个资料库独立保存。
          </p>
          <p>旧隐藏路径偏好不再读取，请重新配置。</p>
          {readError ? (
            <div className="hu-callout" role="alert">
              无法读取已保存规则。当前草稿不会被覆盖。
              <Button onClick={() => void onReload()} disabled={saving}>
                重试读取
              </Button>
            </div>
          ) : null}
          {!edit && !readError ? <p role="status">正在读取规则…</p> : null}
          {!canWrite && edit ? <p role="status">当前资料库不能写入规则。</p> : null}
          <form
            className="hu-form-body"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <Field label="规则文本">
              <textarea
                data-testid="notes-display-rules-text"
                aria-label="规则文本"
                rows={10}
                spellCheck={false}
                value={draft}
                disabled={!edit || !canWrite || saving}
                onChange={(event) => {
                  if (edit) {
                    setEdit({ ...edit, draft: event.target.value });
                    setMessage(null);
                  }
                }}
              />
            </Field>
            {compiled.error || message ? (
              <div role="alert" className="hu-overdue">
                {compiled.error ?? message}
              </div>
            ) : null}
            {conflict && latest ? (
              <div className="hu-callout" data-testid="notes-display-rules-conflict">
                已保存规则有其他版本，当前草稿保留，不能直接覆盖。
                <Button
                  type="button"
                  disabled={saving || readError || !canWrite}
                  onClick={() => {
                    setEdit({ base: latest, draft });
                    setMessage(null);
                  }}
                >
                  确认以最新版本为基础保留当前草稿
                </Button>
                <p>这会让下次保存以当前草稿替换最新规则。也可以取消，回到最新内容。</p>
              </div>
            ) : null}
            <div className="row">
              <Button
                data-testid="notes-display-rules-save"
                type="submit"
                variant="primary"
                loading={saving}
                disabled={!canSave}
              >
                保存
              </Button>
              <Button
                data-testid="notes-display-rules-cancel"
                type="button"
                disabled={!dirty || !latest || saving}
                onClick={cancel}
              >
                取消
              </Button>
              <Button
                data-testid="notes-display-rules-clear"
                type="button"
                disabled={!edit || !canWrite || !draft || saving}
                onClick={() => {
                  if (edit) {
                    setEdit({ ...edit, draft: "" });
                    setMessage(null);
                  }
                }}
              >
                清空
              </Button>
              <span role="status" data-testid="notes-display-rules-status">
                {saving ? "保存中" : !edit ? "待读取" : dirty ? "未保存" : "已保存"}
              </span>
            </div>
          </form>
        </div>
      </SettingsGroup>
      <SettingsGroup title="示例与预览">
        <div className="hu-form-body">
          <p>
            按 Git 忽略规则顺序匹配，区分大小写；空行、# 注释、! 反选、\
            转义均保留。父目录隐藏时，不能仅反选内部单个文件。
          </p>
          <pre>{["*.tmp", "/build/", "out/*", "!out/keep.md"].join("\n")}</pre>
          <div data-testid="notes-display-rules-preview">
            <p>预览仅统计当前已授权索引样本（文件、目录），不会新扫描资料库；未索引项目不计入。</p>
            {preview ? (
              <>
                <p>
                  隐藏 {preview.hidden} / {preview.total} 项样本
                </p>
                {preview.examples.length ? (
                  <ul>
                    {preview.examples.map((x) => (
                      <li key={x.path}>{x.path}</li>
                    ))}
                  </ul>
                ) : null}
              </>
            ) : (
              <p>暂时没有可用的预览结果。</p>
            )}
          </div>
        </div>
      </SettingsGroup>
    </div>
  );
}

export function DisplayIgnoreSettings() {
  const engine = useEngine();
  const qc = useQueryClient();
  const grants = useDiscoveredCapabilities();
  const has = (name: string) => !grants.isError && grants.data?.some((c) => c.name === name) === true;
  const canRead = has("notes.hidden.get");
  const maySave = has("notes.hidden.set");
  const canPreview = has("vault.indexSnapshot");
  const rules = useCapability<DisplayRulePreferences>("notes.hidden.get", {}, { enabled: canRead });
  const index = useCapability<VaultIndexSnapshot>("vault.indexSnapshot", {}, { enabled: canRead && canPreview });
  const vault = useCapability<{ readOnly: boolean }>("vault.location", {});
  const canWrite = canRead && maySave && !vault.isError && vault.data?.readOnly === false;
  const owner = useMemo(() => Symbol(), [engine, canWrite]);
  const committed = useRef<symbol | undefined>(undefined);
  useLayoutEffect(() => {
    committed.current = canWrite ? owner : undefined;
    return () => {
      committed.current = undefined;
    };
  }, [canWrite, owner]);
  const parsed = useMemo(() => (rules.data ? DisplayRulePreferences.safeParse(rules.data) : undefined), [rules.data]);
  const latest = useMemo(() => {
    if (!parsed?.success) return undefined;
    try {
      normalizeDisplayIgnore(parsed.data.displayIgnore);
      return parsed.data;
    } catch {
      return undefined;
    }
  }, [parsed]);
  const samples = useMemo(
    () =>
      (index.data?.entries ?? []).filter((entry) => {
        const parts = entry.path.split("/");
        const dirs = entry.type === "dir" ? parts : parts.slice(0, -1);
        return !dirs.some((part) => part.startsWith("."));
      }),
    [index.data],
  );
  return (
    <DisplayIgnoreEditor
      key={engine.vaultId + ":" + engine.connectionGeneration}
      readAccess={canRead ? "granted" : grants.isPending ? "pending" : "unavailable"}
      latest={canRead ? latest : undefined}
      canWrite={canWrite}
      readError={rules.isError || (!!rules.data && !latest)}
      samples={samples}
      previewUnavailable={!canPreview || index.isError || !index.data}
      onReload={() => (canRead ? rules.refetch() : grants.refetch())}
      onSave={async (input) => {
        const result = DisplayRulePreferences.parse(await engine.call("notes.hidden.set", input, { write: true }));
        const key = queryKey(engine.vaultId, "notes.hidden.get", {});
        if (committed.current !== owner) return result;
        const current = () => qc.getQueryData<DisplayRulePreferences>(key)?.version === input.expectedVersion;
        if (current()) await qc.cancelQueries({ queryKey: key, exact: true });
        if (committed.current !== owner) return result;
        if (current()) qc.setQueryData(key, result);
        void qc.invalidateQueries({ queryKey: key, exact: true });
        return result;
      }}
    />
  );
}
