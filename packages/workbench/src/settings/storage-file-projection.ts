export interface ManagedFile {
  path: string;
  domain: string;
  size: number;
  mtimeMs: number;
}

export interface ManagedFileListing {
  files: ManagedFile[];
  truncated: boolean;
}

export const formatStorageSize = (n: number) =>
  n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;

export function matchingManagedFiles(files: ManagedFile[], domain: string, query: string): ManagedFile[] {
  const needle = query.trim().toLowerCase();
  return files.filter(
    (file) => (domain === "all" || file.domain === domain) && (!needle || file.path.toLowerCase().includes(needle)),
  );
}

export function selectedManagedFile(files: ManagedFile[], selected: string | null): ManagedFile | null {
  return selected === null ? null : (files.find((file) => file.path === selected) ?? null);
}
