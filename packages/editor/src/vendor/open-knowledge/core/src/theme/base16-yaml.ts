import { parse as parseYaml } from 'yaml';
import {
  BASE16_SLOTS,
  type Base16Palette,
  type Base16Scheme,
  type Base16Slot,
  containsNonWhitespace,
  isBase16Hex,
  relativeLuminance,
} from './base16.ts';

export type Base16ParseError =
  | { kind: 'unparseable'; line?: number }
  | { kind: 'not-a-scheme' }
  | { kind: 'missing-slots'; slots: Base16Slot[] }
  | { kind: 'bad-hex'; slots: Base16Slot[] };

export type Base16ParseResult =
  | { ok: true; scheme: Base16Scheme }
  | { ok: false; error: Base16ParseError };

export function parseBase16Scheme(text: string): Base16ParseResult {
  let raw: unknown;
  try {
    raw = parseYaml(text, { schema: 'failsafe' });
  } catch (error) {
    const linePos = (error as { linePos?: [{ line?: number }] })?.linePos;
    const line = typeof linePos?.[0]?.line === 'number' ? linePos[0].line : undefined;
    return { ok: false, error: { kind: 'unparseable', line } };
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: { kind: 'not-a-scheme' } };
  }

  const doc = raw as Record<string, unknown>;
  const nested = doc.palette;
  const source: Record<string, unknown> =
    nested && typeof nested === 'object' && !Array.isArray(nested)
      ? (nested as Record<string, unknown>)
      : doc;

  const palette = {} as Base16Palette;
  const missing: Base16Slot[] = [];
  const badHex: Base16Slot[] = [];
  for (const slot of BASE16_SLOTS) {
    const value = source[slot] ?? source[slot.toLowerCase()];
    if (value === undefined || value === null) {
      missing.push(slot);
      continue;
    }
    const hex = normalizeHex(value);
    if (!hex) {
      badHex.push(slot);
      continue;
    }
    palette[slot] = hex;
  }
  if (missing.length) return { ok: false, error: { kind: 'missing-slots', slots: missing } };
  if (badHex.length) return { ok: false, error: { kind: 'bad-hex', slots: badHex } };
  if (
    (typeof doc.name === 'string' && !containsNonWhitespace(doc.name)) ||
    (typeof doc.author === 'string' && !containsNonWhitespace(doc.author))
  ) {
    return { ok: false, error: { kind: 'not-a-scheme' } };
  }

  return {
    ok: true,
    scheme: {
      name: typeof doc.name === 'string' ? doc.name : 'Imported',
      author: typeof doc.author === 'string' ? doc.author : undefined,
      variant:
        doc.variant === 'light' || doc.variant === 'dark' ? doc.variant : inferVariant(palette),
      palette,
    },
  };
}

function normalizeHex(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  let s = value.trim();
  if (!s.startsWith('#')) s = `#${s}`;
  if (/^#[0-9a-fA-F]{3}$/.test(s)) {
    s = `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`;
  }
  return isBase16Hex(s) ? s.toLowerCase() : null;
}

function inferVariant(p: Base16Palette): 'dark' | 'light' {
  return relativeLuminance(p.base00) < relativeLuminance(p.base05) ? 'dark' : 'light';
}
