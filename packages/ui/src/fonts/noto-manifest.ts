/** This real graph module is replaced at build/dev time by the locked-font compiler.
 * An absent transform is a startup error, not permission to silently use a different font.
 */
export type PackedFontFace = readonly [url: string, packedUnicodeRanges: string];
export const notoFaces: readonly PackedFontFace[] = [];
