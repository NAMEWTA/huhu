import { homeWidgetConfigSchema, type DashboardBoard, type HomeWidgetDefinition } from "@huhu/contracts";
import { Button } from "@huhu/ui";
import { Component, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";

type Instance = DashboardBoard["instances"][number];
type Configure = (config: Instance["config"]) => void;

// A plugin may asynchronously finish configuring a card. Keep the latest board
// patcher for this opening only, even when the same instance is opened again.
export function useDashboardWidgetConfig(id: string | undefined, base: DashboardBoard | undefined, change: Configure) {
  const current = useRef<{ token: symbol; change: Configure } | null>(null);
  const token = useMemo(() => Symbol(id), [id, base]);
  useLayoutEffect(() => {
    current.current = id && base ? { token, change } : null;
    return () => {
      current.current = null;
    };
  }, [id, base, token, change]);
  const update = useMemo<Configure>(
    () => (config) => {
      const live = current.current;
      if (live?.token === token) live.change(config);
    },
    [token],
  );
  return update;
}

function WidgetPlaceholder({ name, message, retry }: { name: string; message: string; retry?: () => void }) {
  return (
    <section className="hu-card">
      <header className="hu-card-head">
        <h2>{name}</h2>
      </header>
      <div className="hu-card-body">
        <p role={retry ? "alert" : "status"}>{message}</p>
      </div>
      {retry ? (
        <footer className="hu-card-foot">
          <Button onClick={retry}>重新加载卡片</Button>
        </footer>
      ) : null}
    </section>
  );
}

export class WidgetBoundary extends Component<{ name: string; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? (
      <WidgetPlaceholder name={this.props.name} message="卡片显示失败" retry={() => this.setState({ failed: false })} />
    ) : (
      this.props.children
    );
  }
}

export function WidgetContent({
  instance,
  name,
  definition,
  renderWidget,
  unavailableReason,
}: {
  instance: Instance;
  name: string;
  definition: HomeWidgetDefinition | undefined;
  renderWidget: (instance: Instance) => ReactNode;
  unavailableReason: (type: string) => string;
}) {
  if (definition && !homeWidgetConfigSchema(definition).safeParse(instance.config).success) {
    return <WidgetPlaceholder name={name} message="卡片配置待修复" />;
  }
  return renderWidget(instance) ?? <WidgetPlaceholder name={name} message={unavailableReason(instance.widgetType)} />;
}
