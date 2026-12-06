/** Send a one-use transfer to the browser download manager. Completion is tracked by the browser. */
export function downloadBrowserTransfer(handle: string): void {
  const link = document.createElement("a");
  link.href = `/api/v1/transfers/${encodeURIComponent(handle)}`;
  link.download = "";
  link.click();
}
