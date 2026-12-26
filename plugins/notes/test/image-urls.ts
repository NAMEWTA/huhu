import { expect, vi } from "vitest";

const live = new Map<string, Blob>();
let serial = 0;

export function observeImageUrls() {
  live.clear();
  vi.stubGlobal(
    "URL",
    class extends URL {
      static override createObjectURL(blob: Blob | MediaSource): string {
        if (!(blob instanceof Blob)) throw new TypeError("image must be a Blob");
        const url = "blob:https://notes.test/image-" + ++serial;
        live.set(url, blob);
        return url;
      }

      static override revokeObjectURL(url: string) {
        expect(live.delete(url), "each image URL must be released exactly once").toBe(true);
      }
    },
  );
}

export function expectImagesReleased() {
  expect([...live.keys()]).toEqual([]);
}

export async function expectPng(url: string | null | undefined, base64: string) {
  expect(url).toMatch(/^blob:/);
  const image = live.get(url!);
  expect(image?.type).toBe("image/png");
  const encoded = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(image!);
  });
  expect(encoded).toBe("data:image/png;base64," + btoa(atob(base64)));
}

export function expectRetired(url: string) {
  expect(url).toMatch(/^blob:/);
  expect(live.has(url)).toBe(false);
}
