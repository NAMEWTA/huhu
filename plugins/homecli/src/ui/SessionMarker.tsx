import { activityLabels, type Activity } from "../shared/workbench-agents.js";

export function SessionMarker({ activity, text = false, decorative = false, label = activityLabels[activity] }: { activity: Activity; text?: boolean; decorative?: boolean; label?: string | undefined }) {
  const icon = <span className="homecli-session-marker" data-state={activity} aria-hidden="true" />;
  if (decorative) return icon;
  if (!text)
    return (
      <span className="homecli-session-status" role="img" aria-label={label}>
        {icon}
      </span>
    );
  return (
    <span className="homecli-session-status">
      {icon}
      {label}
    </span>
  );
}
