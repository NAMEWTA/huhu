import { expect, type Locator } from "@playwright/test";

/** Verify the actual native target after a local scroll, including the rounded corners. */
export async function checkDisclosure(target: Locator) {
  await expect(target).toHaveAttribute("data-button-layout", "disclosure");
  await target.evaluate((node) => node.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" }));
  await expect
    .poll(() =>
      target.evaluate((node) => {
        const { width, height, left, top } = node.getBoundingClientRect();
        return (
          matchMedia("(any-pointer: coarse)").matches &&
          width >= 44 &&
          height >= 44 &&
          [1, width / 2, width - 1].every((x) =>
            [1, height / 2, height - 1].every((y) => node.contains(document.elementFromPoint(left + x, top + y))),
          )
        );
      }),
    )
    .toBe(true);
  const open = await target.getAttribute("aria-expanded");
  expect(["true", "false"]).toContain(open);
  await target.press("Enter");
  await expect(target).toBeFocused();
  await expect(target).toHaveAttribute("aria-expanded", String(open !== "true"));
  await target.press("Space");
  await expect(target).toHaveAttribute("aria-expanded", open!);
}
