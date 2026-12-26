import { Button } from "@huhu/ui/controls";

export function EditorLanguageNotice({
  target,
  error,
  ready,
  retry,
}: {
  target: string;
  error: boolean;
  ready: boolean;
  retry(): void;
}) {
  if (ready && !error) return null;
  const chinese = target.startsWith("zh");
  if (!error) return <div role="status">{chinese ? "正在加载编辑器语言…" : "Loading the editor language…"}</div>;
  return (
    <div role="alert">
      {chinese ? "编辑器语言未能加载。" : "The editor language could not load."}{" "}
      <Button controlSize="compact" type="button" onClick={retry}>
        {chinese ? "重试" : "Retry"}
      </Button>
    </div>
  );
}
