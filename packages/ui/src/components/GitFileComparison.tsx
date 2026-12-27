import "../styles/git-history-entry.css";
import { useState } from "react";
import type { HistoryFileContent } from "@huhu/contracts/git-history";
import { ReviewDiff } from "./ReviewDiff.js";
import { Segmented } from "./Segmented.js";
import { ArrowLeft } from "lucide-react";
import { Button } from "./ui.js";

const states = {
  absent: "此版本无文件",
  binary: "二进制文件，无法显示文本",
  truncated: "文件超过预览上限",
  unavailable: "版本不可用",
  restricted: "受保护文件，无法预览内容",
};

export type GitFileComparisonProps = {
  path: string;
  oldPath?: string | null;
  before: HistoryFileContent;
  after: HistoryFileContent;
  labels: readonly [string, string];
  onBackToFile?: () => void;
};

type Mode = "diff" | "before" | "after";

/** Both the history and sync surfaces supply already authorized, read-only versions. */
export function GitFileComparison(props: GitFileComparisonProps) {
  return <FilePreview key={JSON.stringify([props.path, props.oldPath, ...props.labels])} {...props} />;
}

function FilePreview({ path, oldPath, before, after, labels, onBackToFile }: GitFileComparisonProps) {
  const [mode, setMode] = useState<Mode>("diff");
  const options: { value: Mode; label: string }[] = [{ value: "diff", label: "差异" }];
  if (after.kind === "text") options.push({ value: "after", label: "文件内容" });
  if (before.kind === "text" && (oldPath || after.kind !== "text"))
    options.push({ value: "before", label: after.kind === "absent" ? "删除前" : oldPath ? "改名前" : "旧版内容" });
  const active = options.some((option) => option.value === mode) ? mode : "diff";
  const content = active === "before" ? before : after;
  const notes = [before, after].flatMap((side, index) =>
    side.kind === "text" ? [] : [`${labels[index]} · ${states[side.kind]}`],
  );
  const comparable =
    (before.kind === "text" && (after.kind === "text" || after.kind === "absent")) ||
    (after.kind === "text" && before.kind === "absent");
  return (
    <section className="hu-git-file" aria-label="文件预览">
      <div className="hu-git-file-heading">
        {onBackToFile && (
          <Button variant="ghost" icon={ArrowLeft} onClick={onBackToFile}>
            返回文件
          </Button>
        )}
        {oldPath ? (
          <strong>
            {oldPath} → {path}
          </strong>
        ) : null}
        {options.length > 1 ? (
          <Segmented<Mode> label="文件预览方式" value={active} options={options} onChange={setMode} />
        ) : null}
      </div>
      <div hidden={active !== "diff"}>
        {comparable ? (
          <ReviewDiff
            before={before.kind === "text" ? before.text : ""}
            after={after.kind === "text" ? after.text : ""}
            path={path}
            mode="unified"
            comparison={{ labels, notes }}
          />
        ) : (
          <section className="hu-review-diff hu-review-comparison" aria-label={`差异 ${path}`}>
            <strong>{path}</strong>
            {notes.map((message, index) => (
              <p key={index} role="status">
                {message}
              </p>
            ))}
          </section>
        )}
      </div>
      {active !== "diff" && content.kind === "text" ? (
        <>
          <strong>{active === "before" ? (oldPath ?? path) : path}</strong>
          <small>{labels[active === "before" ? 0 : 1]}</small>
          <pre>{content.text}</pre>
        </>
      ) : null}
    </section>
  );
}
