import { DirectoryFileTree, type FileTreeEntry, type LoadFileTreePage } from "@huhu/ui/file-tree";
import { useEngine } from "@huhu/workbench";
import { useCallback, useState } from "react";
import type { FileDirectory } from "../shared/files.js";

type Props = { fileSessionId: string; cwd: string; showDotFiles: boolean; openPath(path: string): void };

export function FileDirectoryTree(props: Props) {
  const engine = useEngine();
  return <SessionDirectoryTree key={JSON.stringify([engine.connectionGeneration, props.fileSessionId])} {...props} />;
}

function SessionDirectoryTree({ fileSessionId, cwd, showDotFiles, openPath }: Props) {
  const engine = useEngine();
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const loadPage = useCallback<LoadFileTreePage>(
    async (directory, _cursor, signal) => {
      const listing = await engine.call<FileDirectory>(
        "ssh.sftp.list",
        { fileSessionId, path: `/${directory}` },
        { signal },
      );
      return {
        empty: listing.entries.length === 0,
        entries: listing.entries
          .filter(({ name, type }) => type === "dir" && name !== "." && name !== "..")
          .map(({ name }) => ({ path: directory ? `${directory}/${name}` : name, kind: "directory" })),
      };
    },
    [engine, fileSessionId],
  );
  const showEntry = useCallback(
    ({ path }: FileTreeEntry) => showDotFiles || !path.split("/").some((part) => part.startsWith(".")),
    [showDotFiles],
  );

  return (
    <nav aria-label="远端目录树">
      <DirectoryFileTree
        label="远端目录"
        entriesRoot="根目录"
        selected={cwd.replace(/^\//, "")}
        expanded={expanded}
        onExpanded={setExpanded}
        onOpenDirectory={(path) => openPath(`/${path}`)}
        showEntry={showEntry}
        loadPage={loadPage}
      />
    </nav>
  );
}
