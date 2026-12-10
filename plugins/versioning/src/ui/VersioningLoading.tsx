export function VersioningLoading({ label }: { label: string }) {
  return (
    <div className="version-loading" role="status" aria-label={label}>
      <span aria-hidden="true" />
      <span aria-hidden="true" />
      <span aria-hidden="true" />
    </div>
  );
}
