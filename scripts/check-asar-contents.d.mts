import type { RendererManifest } from "../packages/contracts/src/renderer-assets.js";

export function verifyDesktopAsar(
  archive: string,
  projections?: { desktop: string; web: string },
): { entries: number; version: string; commit: string; shared: number };

export function verifyServerDirectory(root: string): RendererManifest;

export function verifyServerArchive(archive: string): Promise<{ files: number; root: string }>;
