import { EntryInput } from "@huhu/ui/controls";
import { Button, IconButton } from "@huhu/ui";
import { ArrowLeft, ArrowRight, ArrowUp, ChevronRight, Pencil, RefreshCw, X, MoreHorizontal } from "lucide-react";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { crumbs, foldCrumbs } from "./file-address.js";
import { FloatingMenu } from "./FloatingMenu.js";

/**
 * 单行地址栏：后退/前进/上级 + 可编辑面包屑 + 刷新。点击空白或编辑键切换为单行完整路径。
 * 面包屑与可编辑路径同位取自 Termix（5ce2d165cf0b80b85b1b7cbf26c8e26d01447acf）FileManagerToolbar；
 * 长路径折叠中间段参考 Netcatty（9d579c10ff1895dc6065f95be3b11a5555b59ab7）SftpBreadcrumb，
 * 历史按钮紧贴地址栏参考 Electerm（43ba6c79b4517da9e492527fa2406f4c8a49f1b3）address-bar。
 */
export function FileAddressBar({
  path,
  ready,
  canBack,
  canForward,
  canUp,
  refreshDisabled,
  onBack,
  onForward,
  onUp,
  onRefresh,
  onNavigate,
}: {
  path: string;
  ready: boolean;
  canBack: boolean;
  canForward: boolean;
  canUp: boolean;
  refreshDisabled: boolean;
  onBack(): void;
  onForward(): void;
  onUp(): void;
  onRefresh(): void;
  /** 跳转成功返回 true；失败时错误由面板展示，地址栏保持编辑状态。 */
  onNavigate(path: string): Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(path);
  const [invalid, setInvalid] = useState(false);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const edit = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const refocusInput = useRef(false);
  const parts = crumbs(path);
  const { head, folded, tail } = foldCrumbs(parts);

  useEffect(() => {
    if (!editing && restoreFocus.current) {
      restoreFocus.current = false;
      edit.current?.focus();
    }
  }, [editing]);

  // 请求期间输入框是 disabled 的，失败后要等 busy 清零、输入框重新可用，才能把焦点还给它。
  useEffect(() => {
    if (!editing || busy || !refocusInput.current) return;
    refocusInput.current = false;
    input.current?.focus();
    input.current?.select();
  }, [editing, busy]);

  function startEditing() {
    if (!ready) return;
    setDraft(path);
    setInvalid(false);
    setEditing(true);
    queueMicrotask(() => input.current?.select());
  }

  function cancel() {
    restoreFocus.current = true;
    setInvalid(false);
    setEditing(false);
  }

  async function submit() {
    const target = draft.trim();
    if (!target || busy) return;
    setBusy(true);
    const moved = await onNavigate(target);
    if (moved) restoreFocus.current = true;
    else refocusInput.current = true;
    setBusy(false);
    if (moved) setEditing(false);
    else setInvalid(true);
  }

  const crumb = ({ path: target, name }: { path: string; name: string }) => (
    <Button
      variant="ghost"
      key={target}
      type="button"
      layout="breadcrumb"
      disabled={!ready}
      title={target}
      aria-current={target === path ? "location" : undefined}
      onClick={() => void onNavigate(target)}
    >
      {name}
    </Button>
  );
  const separated = (items: ReactNode[]) =>
    items.map((item, index) => (
      <Fragment key={index}>
        {index > 0 && <ChevronRight size={12} aria-hidden className="ssh-crumb-separator" />}
        {item}
      </Fragment>
    ));
  const shown = folded.length
    ? [
        ...head.map(crumb),
        <FloatingMenu
          key="folded"
          label="折叠的目录"
          icon={MoreHorizontal}
          align="start"
          entries={folded.map(({ path: target, name }) => ({ label: name, run: () => void onNavigate(target) }))}
        />,
        ...tail.map(crumb),
      ]
    : parts.map(crumb);

  return (
    <div className="ssh-address">
      <div className="ssh-address-history" role="group" aria-label="目录导航">
        <IconButton
          type="button"
          controlSize="compact"
          icon={ArrowLeft}
          label="后退"
          disabled={!ready || !canBack}
          onClick={onBack}
          data-testid="files-back"
        />
        <IconButton
          type="button"
          controlSize="compact"
          icon={ArrowRight}
          label="前进"
          disabled={!ready || !canForward}
          onClick={onForward}
          data-testid="files-forward"
        />
        <IconButton
          type="button"
          controlSize="compact"
          icon={ArrowUp}
          label="上级"
          disabled={!ready || !canUp}
          onClick={onUp}
          data-testid="files-up"
        />
      </div>
      <span className="ssh-visually-hidden" data-testid="files-path">
        {path}
      </span>
      {editing ? (
        <form
          className="ssh-address-edit"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <EntryInput
            variant="inset"
            ref={input}
            name="address"
            value={draft}
            maxLength={4096}
            spellCheck={false}
            aria-label="远端目录路径"
            aria-invalid={invalid || undefined}
            disabled={busy}
            onChange={(event) => {
              setDraft(event.target.value);
              setInvalid(false);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                cancel();
              }
            }}
          />
          <IconButton type="button" controlSize="compact" icon={X} label="取消编辑路径" onClick={cancel} />
        </form>
      ) : (
        <>
          <nav className="ssh-crumbs" aria-label="远端路径导航">
            {separated(shown)}
            <Button
              variant="ghost"
              type="button"
              layout="edit-area"
              aria-label="编辑路径"
              tabIndex={-1}
              disabled={!ready}
              onClick={startEditing}
            />
          </nav>
          <IconButton
            ref={edit}
            type="button"
            controlSize="compact"
            icon={Pencil}
            label="编辑路径"
            disabled={!ready}
            onClick={startEditing}
            data-testid="files-edit-path"
          />
        </>
      )}
      <IconButton
        type="button"
        controlSize="compact"
        icon={RefreshCw}
        label="刷新目录"
        disabled={refreshDisabled}
        onClick={onRefresh}
      />
    </div>
  );
}
