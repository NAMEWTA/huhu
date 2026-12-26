import { notoFaces, type PackedFontFace } from "./noto-manifest.js";
import { canonicalFontRanges, decodeFontRanges } from "./unicode-ranges.js";

const family = "Noto Sans SC Variable";
const faceCount = 101;
const variableMarker = "data-ui-noto-variable";
const descriptors = { style: "normal", weight: "100 900", display: "swap" } as const;
type FontRegistry = Pick<FontFaceSet, "add" | "delete">;

/** Register the real font faces, leaving fetch selection to the browser's Unicode/glyph matching. */
export function registerNotoFaces(
  faces: readonly PackedFontFace[],
  ctor: typeof FontFace,
  fonts: FontRegistry,
): boolean {
  const decoded = faces.map(([url, packed]) => ({ url, unicodeRange: decodeFontRanges(packed) }));
  const registered: FontFace[] = [];
  try {
    const pending = decoded.map(({ url, unicodeRange }) => {
      const face = new ctor(family, `url(${JSON.stringify(url)}) format("woff2-variations")`, {
        ...descriptors,
        unicodeRange,
      });
      // Compare normalized range unions, not a browser-specific CSS serialization.
      // If a browser drops a descriptor, mount the original stylesheet instead.
      if (
        face.status === "error" ||
        face.weight !== descriptors.weight ||
        face.style !== descriptors.style ||
        face.display !== descriptors.display ||
        canonicalFontRanges(face.unicodeRange) !== unicodeRange
      )
        throw new Error("FontFace descriptors unavailable");
      return face;
    });
    for (const face of pending) {
      fonts.add(face);
      registered.push(face);
    }
    // Registration allows axis matching. A failed subset must restore ordinary
    // weight matching for static fallbacks. Reading loaded never starts a fetch.
    if (registered.length === faceCount && typeof document !== "undefined" && fonts === document.fonts) {
      const root = document.documentElement;
      const disable = () => root.removeAttribute(variableMarker);
      for (const face of registered) void face.loaded.catch(disable);
      root.setAttribute(variableMarker, "");
    }
    return true;
  } catch {
    for (const face of registered) fonts.delete(face);
    return false;
  }
}

export type UiFontInstallation = "registered" | "stylesheet" | "system";
let installation: Promise<UiFontInstallation> | undefined;

/** Font availability must never prevent the user's Vault from opening. */
export function installWorkbenchUiFonts(): Promise<UiFontInstallation> {
  return (installation ??= Promise.resolve().then(async () => {
    try {
      const fonts = document.fonts;
      if (
        notoFaces.length === faceCount &&
        typeof FontFace === "function" &&
        fonts &&
        typeof fonts.add === "function" &&
        typeof fonts.delete === "function" &&
        registerNotoFaces(notoFaces, FontFace, fonts)
      )
        return "registered";
    } catch {
      // Runtime decoding/registration failure uses the exact original stylesheet.
      // The production compiler still rejects any missing or changed manifest.
    }
    try {
      return (await import("./noto-fallback.js")).fontFallbackSource;
    } catch {
      // Both delivery paths failed. Preserve ordinary operation and the existing
      // CSS system sans-serif fallback instead of making a font a startup gate.
      console.warn("界面内置字体暂不可用，使用系统字体。");
      return "system";
    }
  }));
}
