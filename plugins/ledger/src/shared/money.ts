import { ledgerMinorToDecimal } from "@huhu/contracts";

/** 界面显示用：整数部分加千分位（"CNY 1,234.56"）。引擎、Markdown 与图表提示仍用无分隔的 displayMoney。 */
export function displayGroupedMoney(amount: string, currency: string) {
  return displayMoney(amount, currency).replace(
    /(-?)(\d+)(\.\d+)?$/,
    (_match, sign: string, whole: string, fraction = "") =>
      `${sign}${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}${fraction}`,
  );
}

export function displayMoney(amount: string, currency: string) {
  // An aggregate may use more digits than an individual stored amount.
  const scale = ledgerMinorToDecimal("0", currency).split(".")[1]?.length ?? 0;
  if (scale === 0) return currency + " " + amount;
  const magnitude = amount.replace(/^-/, "").padStart(scale + 1, "0");
  return `${currency} ${amount.startsWith("-") ? "-" : ""}${magnitude.slice(0, -scale)}.${magnitude.slice(-scale)}`;
}
