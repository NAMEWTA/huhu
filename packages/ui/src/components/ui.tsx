import { Eye, EyeOff, Inbox, Loader2, Search, X, type LucideIcon } from "lucide-react";
import type { ButtonHTMLAttributes, ComponentProps, ReactNode, Ref } from "react";

type ControlSize = "standard" | "compact" | "micro";

/** Native select semantics, shared workbench styling for the control and its picker. */
export function Select({ className = "", controlSize, ...props }: ComponentProps<"select"> & { controlSize?: ControlSize }) {
  return <select {...props} className={`hu-select ${className}`.trimEnd()} data-control-size={controlSize} />;
}

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  ref?: Ref<HTMLButtonElement>;
  variant?: ButtonVariant;
  loading?: boolean;
  icon?: LucideIcon;
  controlSize?: ControlSize;
}

/** loading 期间禁止重复触发。 */
export function Button({ variant = "secondary", loading = false, icon, controlSize, disabled, onClick, className = "", children, ...rest }: ButtonProps) {
  const Icon = loading ? Loader2 : icon;
  return (
    <button
      type="button"
      {...rest}
      className={`hu-btn${variant === "secondary" ? "" : ` hu-btn-${variant}`} ${className}`.trim()}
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

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  ref?: Ref<HTMLButtonElement>;
  icon: LucideIcon;
  /** 无障碍名称，同时作为悬停提示。 */
  label: string;
  controlSize?: ControlSize;
  iconClassName?: string;
  /** Row actions expand their touch target. Use a data-row-actions ancestor to reveal them on interaction. */
  rowAction?: "always" | "on-interaction";
  /** Explicit glyph size for app-specific symbols such as the 12px tab close. */
  size?: number;
}

/** 图标按钮的可操作名称独立于 glyph 和反馈状态。 */
export function SecretVisibilityButton({ visible, onChange }: { visible: boolean; onChange(visible: boolean): void }) {
  return <IconButton icon={visible ? EyeOff : Eye} label={visible ? "隐藏密钥" : "显示密钥"} aria-pressed={visible} onClick={() => onChange(!visible)} />;
}

export function IconButton({ icon: Icon, label, size, controlSize, className = "", iconClassName, rowAction, onClick, ...rest }: IconButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      className={`hu-icon-btn ${className}`.trim()}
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
      <Icon {...(size === undefined ? { className: `hu-control-icon ${iconClassName ?? ""}`.trimEnd() } : { size, className: iconClassName })} aria-hidden />
    </button>
  );
}

export function Field({ label, htmlFor, description, error, children }: { label: string; htmlFor?: string; description?: string | undefined; error?: string | null | undefined; children: ReactNode }) {
  return (
    <div className="hu-field">
      {htmlFor ? (
        <label className="hu-field-label" htmlFor={htmlFor}>
          {label}
        </label>
      ) : (
        <span className="hu-field-label">{label}</span>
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

export function Badge({ tone = "neutral", children, "data-testid": testId }: { tone?: BadgeTone; children: ReactNode; "data-testid"?: string }) {
  return (
    <span className={`hu-badge hu-badge-${tone}`} {...(testId ? { "data-testid": testId } : {})}>
      {children}
    </span>
  );
}

export function Banner({ tone = "warning", children, action, "data-testid": testId }: { tone?: "warning" | "danger" | "blue"; children: ReactNode; action?: ReactNode; "data-testid"?: string }) {
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={`hu-banner hu-banner-${tone}`} {...(testId ? { "data-testid": testId } : {})}>
      <span>{children}</span>
      {action}
    </div>
  );
}

export function EmptyState({ title, hint, action, icon: Icon = Inbox, variant = "compact" }: { title: string; hint?: string | undefined; action?: ReactNode; icon?: LucideIcon; variant?: "compact" | "page" }) {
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
export function PageHead({ eyebrow, title, description, actions, children }: { eyebrow?: string; title: string; description?: string; actions?: ReactNode; children?: ReactNode }) {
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
  className = "",
  controlSize,
  inputRef,
  maxLength,
  "data-testid": testId,
}: {
  value: string;
  onChange(v: string): void;
  placeholder?: string;
  label?: string;
  className?: string;
  controlSize?: ControlSize;
  inputRef?: ComponentProps<"input">["ref"];
  maxLength?: number;
  "data-testid"?: string;
}) {
  return (
    <div className={`hu-search-box ${className}`.trim()} data-control-size={controlSize}>
      <Search className="hu-control-icon" aria-hidden />
      <input ref={inputRef} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} maxLength={maxLength} data-testid={testId} />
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
