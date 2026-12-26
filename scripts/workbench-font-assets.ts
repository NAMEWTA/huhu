/** Preserve on-demand font binaries in both renderer graphs, including the API fallback stylesheet.
 * Only the two bundled Fontsource families opt out; Vite keeps its original policy for every other asset.
 */
export function workbenchFontAssetInlineLimit(filePath: string): false | undefined {
  const source = filePath.replaceAll("\\", "/");
  if (
    /(?:^|\/)@fontsource-variable\/jetbrains-mono\/files\/jetbrains-mono-[a-z-]+\.woff2$/i.test(source) ||
    /(?:^|\/)@fontsource-variable\/noto-sans-sc\/files\/noto-sans-sc-[a-z0-9-]+\.woff2$/i.test(source)
  )
    return false;
  return undefined;
}
