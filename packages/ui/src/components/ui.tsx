import { CircleQuestionMark, Eye, EyeOff, Inbox, Loader2, Search, X, type LucideIcon } from "lucide-react";
import { useId, useState } from "react";
import { AnchoredPopover } from "./AnchoredPopover.js";
import type { AriaAttributes, ComponentProps, ReactNode } from "react";
import { controlMotion } from "./control-motion.js";

type ControlSize = "standard" | "compact" | "micro" | "medium" | "large";

interface ControlProps extends AriaAttributes {
  className?: never;
  style?: never;
  "data-testid"?: string | undefined;
}

type SelectProps = ControlProps &
  Pick<
    ComponentProps<"select">,
    | "children"
    | "ref"
    | "id"
    | "name"
    | "title"
    | "autoFocus"
    | "disabled"
    | "required"
    | "form"
    | "value"
    | "defaultValue"
    | "onChange"
    | "onBlur"
    | "onFocus"
    | "onKeyDown"
    | "multiple"
  > & {
    controlSize?: ControlSize;
  };

export function Select({ controlSize, style: _style, className: _className, ...props }: SelectProps) {
  return <select {...props} className="hu-select" data-control-size={controlSize} />;
}

export function EntryForm({
  variant = "inline",
  children,
  onSubmit,
  "data-testid": testId,
}: Pick<ComponentProps<"form">, "children" | "onSubmit"> & { variant?: "inline" | "pill"; "data-testid"?: string }) {
  return (
    <form
      className="hu-entry-form"
      data-entry={variant}
      data-control-hit-box=""
      data-testid={testId}
      onSubmit={onSubmit}
    >
      {children}
    </form>
  );
}

type EntryProps = ControlProps &
  Pick<
    ComponentProps<"input">,
    | "ref"
    | "id"
    | "name"
    | "type"
    | "value"
    | "disabled"
    | "enterKeyHint"
    | "maxLength"
    | "autoFocus"
    | "spellCheck"
    | "placeholder"
    | "onChange"
    | "onCompositionStart"
    | "onCompositionEnd"
    | "onKeyDown"
  >;

/** Inline text entry shares a focus ring and a hit target across capture forms. */
export function EntryInput({
  variant = "inline",
  style: _style,
  className: _className,
  ...props
}: EntryProps & { variant?: "inline" | "pill" | "inset" }) {
  return <input {...props} className="hu-entry-input" data-entry={variant} />;
}

type ActionProps = ControlProps &
  Pick<
    ComponentProps<"button">,
    | "ref"
    | "id"
    | "role"
    | "title"
    | "type"
    | "name"
    | "value"
    | "form"
    | "formNoValidate"
    | "autoFocus"
    | "tabIndex"
    | "disabled"
    | "onClick"
    | "onDoubleClick"
    | "onFocus"
    | "onBlur"
    | "onKeyDown"
    | "onKeyUp"
    | "draggable"
    | "onDragStart"
    | "onDragEnd"
    | "onContextMenu"
    | "onMouseDown"
    | "onPointerDown"
    | "onPointerMove"
    | "onPointerUp"
    | "onLostPointerCapture"
  > & { controlSize?: ControlSize };

export interface ButtonProps extends ActionProps {
  children?: ReactNode;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  layout?:
    | "item"
    | "choice"
    | "preview"
    | "history"
    | "disclosure"
    | "breadcrumb"
    | "edit-area"
    | "pill"
    | "chip"
    | "tab-overflow"
    | "titlebar-search"
    | "footer-action"
    | "footer-link";
  rowAppearance?: "inset" | "navigation-link" | "search";
  active?: boolean;
  loading?: boolean;
  icon?: LucideIcon;
}

/** loading 期间禁止重复触发。 */
export function Button({
  variant = "secondary",
  loading = false,
  icon,
  controlSize,
  disabled,
  onClick,
  layout,
  rowAppearance,
  active,
  className: _className,
  style: _style,
  children,
  ...rest
}: ButtonProps) {
  const Icon = loading ? Loader2 : icon;
  const tone = variant === "primary" || variant === "ghost" || variant === "danger" ? ` hu-btn-${variant}` : "";
  return (
    <button
      type="button"
      {...rest}
      className={`hu-btn${tone}${layout === "tab-overflow" ? " hu-tabstrip-more" : ""}`}
      data-button-layout={layout}
      data-row-appearance={rowAppearance}
      data-highlighted={active || undefined}
      data-control-size={controlSize}
      disabled={disabled || loading}
      aria-busy={loading || rest["aria-busy"]}
      onClick={(event) => {
        if (rest["aria-disabled"] === true || rest["aria-disabled"] === "true") {
          event.preventDefault();
          return;
        }
        onClick?.(event);
      }}
    >
      {Icon ? <Icon className={loading ? "hu-control-icon hu-spin" : "hu-control-icon"} aria-hidden /> : null}
      {children}
    </button>
  );
}

/** The primary action and its independent trailing actions share one row highlight. */
export function ActionListItem({ children, "data-testid": testId }: { children: ReactNode; "data-testid"?: string }) {
  return (
    <li className="hu-control-action-row" data-row-actions="" data-testid={testId}>
      {children}
    </li>
  );
}

export interface IconButtonProps extends ActionProps {
  icon: LucideIcon;
  /** 无障碍名称，同时作为悬停提示。 */
  label: string;
  variant?: "primary" | "drag" | "step" | "tab-close";
  active?: boolean;
  disclosure?: "right" | "down";
  /** Row actions expand their touch target. Use a data-row-actions ancestor to reveal them on interaction. */
  rowAction?: "always" | "on-interaction";
}

/** 图标按钮的可操作名称独立于 glyph 和反馈状态。 */
export function SecretVisibilityButton({
  visible,
  onChange,
  subject = "密钥",
  disabled,
}: {
  visible: boolean;
  onChange(visible: boolean): void;
  subject?: string;
  disabled?: boolean;
}) {
  return (
    <IconButton
      icon={visible ? EyeOff : Eye}
      label={`${visible ? "隐藏" : "显示"}${subject}`}
      disabled={disabled}
      aria-pressed={visible}
      onClick={() => onChange(!visible)}
    />
  );
}

export function IconButton({
  icon: Icon,
  label,
  variant,
  active,
  disclosure,
  controlSize,
  className: _className,
  style: _style,
  rowAction,
  onClick,
  ...rest
}: IconButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      className={variant === "tab-close" ? "hu-icon-btn hu-tabstrip-close" : "hu-icon-btn"}
      data-icon-variant={variant}
      data-highlighted={active || undefined}
      data-disclosure={disclosure}
      data-control-size={controlSize}
      data-row-action={rowAction}
      aria-label={label}
      title={rest.title ?? label}
      onClick={(event) => {
        if (rest["aria-disabled"] === true || rest["aria-disabled"] === "true") {
          event.preventDefault();
          return;
        }
        onClick?.(event);
      }}
    >
      <Icon className={disclosure ? `hu-control-icon ${controlMotion.chevron}` : "hu-control-icon"} aria-hidden />
    </button>
  );
}

function FieldHelp({ label, help }: { label: string; help: string }) {
  const id = useId();
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  const title = label + "帮助";
  return (
    <>
      <IconButton
        ref={setAnchor}
        icon={CircleQuestionMark}
        label={title}
        controlSize="compact"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-haspopup="dialog"
        onClick={() => setOpen(!open)}
      />
      <AnchoredPopover
        variant="field"
        role="dialog"
        aria-label={title}
        id={id}
        anchor={anchor}
        returnFocus={anchor}
        open={open}
        onOpenChange={setOpen}
      >
        <div className="hu-field-help" tabIndex={-1} data-popover-focus="">
          {help}
        </div>
      </AnchoredPopover>
    </>
  );
}

export function Field({
  label,
  htmlFor,
  help,
  description,
  error,
  children,
  divided,
  layout,
}: {
  label: string;
  htmlFor?: string;
  help?: string;
  description?: string | undefined;
  error?: string | null | undefined;
  children: ReactNode;
  divided?: boolean;
  layout?: "inline" | undefined;
}) {
  const caption = htmlFor ? (
    <label className="hu-field-label" htmlFor={htmlFor}>
      {label}
    </label>
  ) : (
    <span className="hu-field-label">{label}</span>
  );
  return (
    <div className="hu-field" data-divided={divided || undefined} data-layout={layout}>
      {help ? (
        <div className="hu-field-help-label">
          {caption}
          <FieldHelp label={label} help={help} />
        </div>
      ) : (
        caption
      )}
      {children}
      {description ? <span className="hu-field-description">{description}</span> : null}
      {error ? (
        <span id={htmlFor ? `${htmlFor}-error` : undefined} role="alert" className="hu-field-error">
          {error}
        </span>
      ) : null}
    </div>
  );
}

export type BadgeTone = "neutral" | "success" | "warning" | "danger" | "blue" | "violet";

export function Badge({
  tone = "neutral",
  children,
  "data-testid": testId,
}: {
  tone?: BadgeTone;
  children: ReactNode;
  "data-testid"?: string;
}) {
  return (
    <span className={`hu-badge hu-badge-${tone}`} {...(testId ? { "data-testid": testId } : {})}>
      {children}
    </span>
  );
}

export function Banner({
  tone = "warning",
  children,
  action,
  "data-testid": testId,
}: {
  tone?: "warning" | "danger" | "blue";
  children: ReactNode;
  action?: ReactNode;
  "data-testid"?: string;
}) {
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={`hu-banner hu-banner-${tone}`}
      {...(testId ? { "data-testid": testId } : {})}
    >
      <span>{children}</span>
      {action}
    </div>
  );
}

export function EmptyState({
  title,
  hint,
  action,
  icon: Icon = Inbox,
  variant = "compact",
}: {
  title: string;
  hint?: string | undefined;
  action?: ReactNode;
  icon?: LucideIcon;
  variant?: "compact" | "page";
}) {
  return (
    <div className="hu-empty-state" data-variant={variant}>
      <div className="hu-empty-icon">
        <Icon size={variant === "page" ? 30 : 22} aria-hidden />
      </div>
      <h3>{title}</h3>
      {hint ? <p>{hint}</p> : null}
      {action}
    </div>
  );
}

/** 页头（原型 PageHead）：eyebrow / 标题 / 说明 + 右侧操作区。 */
export function PageHead({
  eyebrow,
  title,
  description,
  actions,
  children,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="hu-page-head">
      <div className="hu-flex-fill">
        {eyebrow ? <div className="hu-eyebrow">{eyebrow}</div> : null}
        <h1>{title}</h1>
        {description ? <p>{description}</p> : null}
        {children}
      </div>
      {actions ? <div className="hu-page-actions">{actions}</div> : null}
    </header>
  );
}

/** 搜索框（原型 SearchBox）：左侧放大镜，有内容时右侧出现清空按钮。 */
export function SearchBox({
  value,
  onChange,
  placeholder = "搜索…",
  label = placeholder,
  controlSize,
  inputRef,
  id,
  type,
  required,
  maxLength,
  "data-testid": testId,
}: {
  value: string;
  onChange(v: string): void;
  placeholder?: string;
  label?: string;
  controlSize?: ControlSize;
  inputRef?: ComponentProps<"input">["ref"];
  id?: string;
  type?: "search";
  required?: boolean;
  maxLength?: number;
  "data-testid"?: string;
}) {
  return (
    <div className="hu-search-box" data-control-size={controlSize}>
      <Search className="hu-control-icon" aria-hidden />
      <input
        ref={inputRef}
        id={id}
        type={type}
        required={required}
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        data-testid={testId}
      />
      {value ? (
        <button
          type="button"
          aria-label="清空搜索"
          onClick={(event) => {
            event.currentTarget.parentElement?.querySelector("input")?.focus();
            onChange("");
          }}
        >
          <X size={12} aria-hidden />
        </button>
      ) : null}
    </div>
  );
}
