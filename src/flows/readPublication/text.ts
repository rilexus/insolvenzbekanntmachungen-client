/** Reading the texts behind the rows of the results page. */
import type { Page } from "@rilexus/browser";

const OPEN_TEXT = "Veröffentlichungstext anzeigen";
const TEXT_TIMEOUT = 30_000;

// The site puts a publication's text in this hidden field, and then shows it in a popup window.
const TEXT_FIELD = `document.getElementById("frm_text:ihd_text")`;

/**
 * Opens the text of each of these rows, and returns the texts in the same order.
 *
 * @param rows The rows' positions in the list, counted from 0.
 * @param rowCount How many rows the list has.
 */
export async function readTexts(page: Page, rows: number[], rowCount: number): Promise<string[]> {
  const buttons = await page.getAllByRole("button", { name: OPEN_TEXT });
  if (buttons.length !== rowCount) {
    throw new Error(`The list has ${rowCount} rows, but ${buttons.length} buttons for a text.`);
  }
  try {
    const texts: string[] = [];
    for (const row of rows) texts.push(await readText(page, buttons[row] as string));
    return texts;
  } finally {
    await page.evaluate(`typeof popupWindow !== "undefined" && popupWindow?.close()`);
  }
}

async function readText(page: Page, button: string): Promise<string> {
  // Without this, the text of the row before could pass for this one's.
  await page.evaluate(`void (${TEXT_FIELD}.value = "")`);
  await page.click(button);
  const { text, error } = await page.waitFor(
    async () => {
      const result = await page.evaluate<{ text: string; error: string }>(`({
        text: ${TEXT_FIELD}?.value.trim() ?? "",
        error: document.querySelector("#msgs_err td")?.textContent.trim() ?? "",
      })`);
      if (!result.text && !result.error) throw new Error("The publication's text didn't load.");
      return result;
    },
    { timeout: TEXT_TIMEOUT },
  );
  if (!text) throw new Error(error);
  return text;
}
