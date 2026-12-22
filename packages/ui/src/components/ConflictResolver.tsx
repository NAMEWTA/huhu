import { CopyFeedbackButton } from "./feedback.js";
import { Button } from "./ui.js";

/** The owner supplies display text, retains the full draft and owns the version used for resubmission. */
export interface ConflictField {
  label: string;
  local: string;
  latest: string;
}

export interface ConflictResolverProps {
  fields: readonly ConflictField[];
  loading?: boolean;
  onCopy(): void | boolean | Promise<void | boolean>;
  onCancel(): void;
  onResubmit(): void;
}

export function ConflictResolver({ fields, loading = false, onCopy, onCancel, onResubmit }: ConflictResolverProps) {
  const changes = fields.filter((field) => field.local !== field.latest);
  return (
    <div className="hu-conflict-resolver" aria-busy={loading || undefined}>
      {changes.length ? (
        <table aria-label="字段冲突对比">
          <thead>
            <tr>
              <th scope="col">字段</th>
              <th scope="col">本地修改</th>
              <th scope="col">最新版本</th>
            </tr>
          </thead>
          <tbody>
            {changes.map(({ label, local, latest }) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                <td>{local || <em>空值</em>}</td>
                <td>{latest || <em>空值</em>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p>本地修改与最新版本一致。</p>
      )}
      <div className="hu-conflict-actions">
        <CopyFeedbackButton label="复制本地修改" text="复制本地修改" onCopy={onCopy} />
        <Button disabled={loading} onClick={onCancel}>
          取消离开
        </Button>
        <Button variant="primary" loading={loading} onClick={onResubmit}>
          基于最新版本重提
        </Button>
      </div>
    </div>
  );
}
