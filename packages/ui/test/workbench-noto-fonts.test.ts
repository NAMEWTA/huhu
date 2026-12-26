import { readFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import postcss from "postcss";
import { expect, test, vi } from "vitest";
import { compileWorkbenchNoto, workbenchNotoModule } from "../../../scripts/workbench-noto-fonts.js";
import { decodeFontRanges } from "../src/fonts/unicode-ranges.js";
import { registerNotoFaces } from "../src/fonts/workbench-fonts.js";

const workspace = path.resolve(import.meta.dirname, "../../..");

// A deliberately independent oracle: expand each original Unicode member instead
// of using the compiler/runtime's interval-merging or delta arithmetic.
function members(value: string): number[] {
  const all = new Set<number>();
  for (const term of value.split(",")) {
    const [first, last] = term.trim().slice(2).toLowerCase().split("-");
    const start = Number.parseInt(first!.replaceAll("?", "0"), 16);
    const end = Number.parseInt(last ?? first!.replaceAll("?", "f"), 16);
    for (let point = start; point <= end; point++) all.add(point);
  }
  return [...all].sort((a, b) => a - b);
}

test("locked Noto's 101 faces retain exact original URL order, descriptors and every Unicode member", () => {
  const { faces, source } = compileWorkbenchNoto(workspace);
  const original = readFileSync(source, "utf8");
  const expected: Record<string, string>[] = [];
  postcss.parse(original).walkAtRules("font-face", (face) => {
    const properties: Record<string, string> = {};
    face.walkDecls((decl) => {
      properties[decl.prop] = decl.value;
    });
    expected.push(properties);
  });
  expect(faces).toHaveLength(101);
  expect(expected).toHaveLength(101);
  for (const [index, face] of faces.entries()) {
    const props = expected[index]!;
    expect(props["font-family"]).toBe("'Noto Sans SC Variable'");
    expect(props["font-weight"]).toBe("100 900");
    expect(props["font-style"]).toBe("normal");
    expect(props["font-display"]).toBe("swap");
    const name = props.src!.match(/url\(\.\/files\/([^)]*)\)/)![1];
    expect(path.basename(face.file)).toBe(name);
    expect(members(decodeFontRanges(face.packed)), name).toEqual(members(props["unicode-range"]!));
  }
  expect(compileWorkbenchNoto(workspace).faces).toEqual(faces);
  expect(workbenchNotoModule(faces).match(/\?url&no-inline/g)).toHaveLength(101);
  expect(workbenchNotoModule(faces)).not.toContain("data:");
  // Genuine compact metadata; not the original raw CSS text hidden in a JS chunk.
  const payload = JSON.stringify(faces.map(({ file, packed }) => [path.basename(file), packed]));
  expect(Buffer.byteLength(payload)).toBeLessThan(45_000);
  expect(gzipSync(payload).length).toBeLessThan(gzipSync(original).length * 0.6);
});

test("construct and validate each face before adding it; never eagerly load a binary", async () => {
  const { faces } = compileWorkbenchNoto(workspace);
  const list = faces.map(({ file, packed }) => ["/assets/" + path.basename(file), packed] as const);
  const load = vi.fn();
  const constructed: Face[] = [];
  class Face {
    readonly status = "unloaded";
    readonly weight: string;
    readonly style: string;
    readonly display: string;
    readonly unicodeRange: string;
    readonly load = load;
    fail!: (error: Error) => void;
    readonly loaded = new Promise<Face>((_, reject) => {
      this.fail = reject;
    });
    constructor(
      readonly family: string,
      readonly source: string,
      descriptors: FontFaceDescriptors,
    ) {
      this.weight = descriptors.weight!;
      this.style = descriptors.style!;
      this.display = descriptors.display!;
      // Exercise the same case/space normalization as browser CSS serialization.
      this.unicodeRange = descriptors.unicodeRange!.toUpperCase().replaceAll(",", ", ");
      constructed.push(this);
    }
  }
  const add = vi.fn();
  const del = vi.fn();
  const fonts = { add, delete: del } as unknown as FontFaceSet;
  const ctor = Face as unknown as typeof FontFace;
  expect(registerNotoFaces(list, ctor, fonts)).toBe(true);
  expect(constructed).toHaveLength(101);
  expect(add.mock.calls.map(([face]) => face)).toEqual(constructed);
  expect(constructed.map(({ source }) => source)).toEqual(
    list.map(([url]) => `url("${url}") format("woff2-variations")`),
  );
  expect(
    constructed.every(
      ({ family, weight, style, display }) =>
        family === "Noto Sans SC Variable" && weight === "100 900" && style === "normal" && display === "swap",
    ),
  ).toBe(true);
  expect(load).not.toHaveBeenCalled();
  expect(del).not.toHaveBeenCalled();

  class DroppedRange extends Face {
    override readonly unicodeRange = "U+0-10FFFF";
  }
  add.mockClear();
  expect(registerNotoFaces(list.slice(0, 2), DroppedRange as unknown as typeof FontFace, fonts)).toBe(false);
  expect(add).not.toHaveBeenCalled();

  add
    .mockImplementationOnce(() => undefined)
    .mockImplementationOnce(() => {
      throw new Error("FontFaceSet rejected");
    });
  expect(registerNotoFaces(list.slice(0, 2), ctor, fonts)).toBe(false);
  expect(del).toHaveBeenCalledTimes(1);
  expect(del).toHaveBeenCalledWith(add.mock.calls[0]![0]);
  expect(load).not.toHaveBeenCalled();

  const attributes = new Set<string>();
  const root = {
    setAttribute: (name: string) => attributes.add(name),
    removeAttribute: (name: string) => attributes.delete(name),
  };
  vi.stubGlobal("document", { documentElement: root, fonts });
  try {
    expect(registerNotoFaces(list, ctor, { add, delete: del })).toBe(true);
    expect(attributes.has("data-ui-noto-variable")).toBe(false);
    add.mockImplementationOnce(() => {
      throw new Error("FontFaceSet rejected");
    });
    expect(registerNotoFaces(list, ctor, fonts)).toBe(false);
    expect(attributes.has("data-ui-noto-variable")).toBe(false);
    expect(registerNotoFaces(list, ctor, fonts)).toBe(true);
    expect(attributes.has("data-ui-noto-variable")).toBe(true);
    const failed = constructed.at(-1)!;
    failed.fail(new Error("Font binary unavailable"));
    await expect(failed.loaded).rejects.toThrow("Font binary unavailable");
    expect(attributes.has("data-ui-noto-variable")).toBe(false);
    expect(load).not.toHaveBeenCalled();
    expect(del).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllGlobals();
  }
});
