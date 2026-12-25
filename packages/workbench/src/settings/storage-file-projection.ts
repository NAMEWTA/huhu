export interface ManagedFile {
  path: string;
  domain: string;
  size: number;
  mtimeMs: number;
}

export const formatStorageSize = (n: number) =>
  n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;

export function matchingManagedFiles(files: ManagedFile[], domain: string, query: string): ManagedFile[] {
  return files.filter(
    (f) =>
      (domain === "all" || f.domain === domain) &&
      (query.trim() === "" || f.path.toLowerCase().includes(query.trim().toLowerCase())),
  );
}

export function selectedManagedFile(files: ManagedFile[], selected: string | null): ManagedFile | null {
  return files.find((f) => f.path === selected) ?? null;
}
