const assetAttributes = [
  ["script[src], img[src], source[src], audio[src], video[src]", "src"],
  ["video[poster]", "poster"],
  ['link[rel~="stylesheet"][href], link[rel~="icon"][href], link[rel~="modulepreload"][href]', "href"],
] as const;

/** Inspect the saved markup in an inert template whose nodes never enter the workbench document. */
export function previewResources(path: string, source: string): string[] {
  const template = document.createElement("template");
  template.innerHTML = source;
  const root = new URL("https://preview.invalid/document/");
  const page = new URL(path.split("/").map(encodeURIComponent).join("/"), root);
  const assets = new Set<string>();
  for (const [selector, attribute] of assetAttributes) {
    for (const element of template.content.querySelectorAll(selector)) {
      const value = element.getAttribute(attribute)?.trim();
      if (!value || /^([/#\\]|[a-z][\w+.-]*:)/i.test(value)) continue;
      try {
        const url = new URL(value, page);
        if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname)) continue;
        const segments = url.pathname.slice(root.pathname.length).split("/").map(decodeURIComponent);
        // oxlint-disable-next-line no-control-regex -- Asset path segments exclude ASCII control bytes after URL decoding.
        if (segments.some((segment) => !segment || /[/\\\u0000-\u001f]/u.test(segment))) continue;
        const relative = segments.join("/");
        if (relative !== path) assets.add(relative);
      } catch {
        // Invalid URLs remain the preview document's own broken references.
      }
    }
  }
  return [...assets];
}
