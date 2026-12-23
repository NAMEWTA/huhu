import { useId, type ComponentPropsWithoutRef, type ReactNode } from "react";

type SettingsGroupProps = Omit<ComponentPropsWithoutRef<"section">, "title"> & {
  as?: "section" | "form";
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
};

export function SettingsGroup({
  as: Group = "section",
  title,
  description,
  actions,
  children,
  className,
  ...props
}: SettingsGroupProps) {
  const headingId = useId();
  return (
    <Group
      {...props}
      className={className ? `hu-settings-section-group ${className}` : "hu-settings-section-group"}
      aria-labelledby={props["aria-label"] ? undefined : headingId}
    >
      <header className="hu-settings-group-heading">
        <div>
          <h2 id={headingId}>{title}</h2>
          {description ? <p>{description}</p> : null}
        </div>
        {actions}
      </header>
      <div className="hu-settings-group">{children}</div>
    </Group>
  );
}

interface SettingsRowProps {
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  /** 单个原生表单字段可使用行本身作为标签。 */
  label?: boolean;
  fullWidth?: boolean;
}

export function SettingsRow({ title, description, children, label, fullWidth }: SettingsRowProps) {
  const Row = label ? "label" : "div";
  const Slot = label ? "span" : "div";
  return (
    <Row className="hu-settings-row" data-full-width={fullWidth ? "" : undefined}>
      <Slot className="hu-settings-row-copy">
        <strong>{title}</strong>
        {description ? <Slot className="hu-settings-row-description">{description}</Slot> : null}
      </Slot>
      {children ? <Slot className="hu-settings-row-control">{children}</Slot> : null}
    </Row>
  );
}
