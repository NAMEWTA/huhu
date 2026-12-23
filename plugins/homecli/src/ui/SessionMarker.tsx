import { activityLabels, type Activity } from "../shared/workbench-agents.js";

export function SessionMarker({
  activity,
  text = false,
  decorative = false,
  label = activityLabels[activity],
  testId,
}: {
  activity: Activity;
  text?: boolean;
  decorative?: boolean;
  label?: string | undefined;
  testId?: string | undefined;
}) {
  const icon = (
    <span
      className={`homecli-session-marker${activity === "waiting" ? " hu-status-pulse" : ""}`}
      data-pulse={activity === "waiting" ? "brief" : undefined}
      data-state={activity}
      aria-hidden="true"
    />
  );
  if (decorative) return icon;
  if (!text)
    return (
      <span className="homecli-session-status" role="img" aria-label={label} data-testid={testId}>
        {icon}
      </span>
    );
  return (
    <span className="homecli-session-status" data-testid={testId}>
      {icon}
      {label}
    </span>
  );
}
