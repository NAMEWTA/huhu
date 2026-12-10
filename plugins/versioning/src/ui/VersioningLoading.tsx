import { controlMotion } from "@huhu/ui";

export function VersioningLoading({ label }: { label: string }) {
  return (
    <div className={`version-loading ${controlMotion.fadeIn}`} role="status" aria-label={label}>
      <span aria-hidden="true" />
      <span aria-hidden="true" />
      <span aria-hidden="true" />
    </div>
  );
}
