import { expect, type Locator, type Page } from "@playwright/test";

export async function addComment(page: Page, editor: Locator, quote: string, body: string): Promise<void> {
  const passage = editor.getByText(quote, { exact: true });
  await passage.click();
  await passage.evaluate((node) => {
    const range = document.createRange();
    range.selectNodeContents(node);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    document.dispatchEvent(new Event("selectionchange"));
  });
  await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe(quote);
  await page.getByTestId("comment-bubble-button").click();
  const input = page.getByTestId("comment-composer").getByRole("textbox");
  await input.fill(body);
  await input.press("Enter");
  await expect(editor.getByText(quote, { exact: true })).toHaveAttribute("data-comment-thread", /.+/);
}
