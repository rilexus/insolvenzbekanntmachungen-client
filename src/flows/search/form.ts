/** Filling in the controls of the search form. Finds them by their German labels. */
import type { Page } from "@rilexus/browser";

const SELECT_TIMEOUT = 10_000;

/** Waits until the page has loaded, so that its scripts handle the form's changes. */
export async function waitForForm(page: Page): Promise<void> {
  await page.findByRole("button", { name: "Suchen", timeout: 30_000 });
  await page.waitFor(async () => {
    const isLoaded = await page.evaluate<boolean>(
      `document.readyState === "complete" && typeof mojarra !== "undefined"`,
    );
    if (!isLoaded) throw new Error("The search form isn't ready.");
  });
}

/** Replaces a text field's value and checks that the page kept it. */
export async function fillText(page: Page, label: string, value: string): Promise<void> {
  const field = await page.findByRole("textbox", { name: label });
  await page.type(field, value, { replace: true });
  await expectValue(page, field, label, value);
}

/** Sets a date field. Typing depends on the browser's language, so this sets the value directly. */
export async function fillDate(page: Page, label: string, isoDate: string): Promise<void> {
  const field = await page.findByLabelText(label);
  await page.evaluateOn(
    field,
    `function (value) {
      this.value = value;
      this.dispatchEvent(new Event("input", { bubbles: true }));
      this.dispatchEvent(new Event("change", { bubbles: true }));
    }`,
    isoDate,
  );
  await expectValue(page, field, label, isoDate);
}

async function expectValue(
  page: Page,
  field: string,
  label: string,
  expected: string,
): Promise<void> {
  const actual = await page.evaluateOn(field, "function () { return this.value; }");
  if (actual !== expected) {
    throw new Error(`The field "${label}" contains "${actual}", not "${expected}".`);
  }
}

/**
 * Picks the option with this text in a list. Waits while the list is disabled, because the page
 * loads the courts after you pick a state.
 */
export async function pickOption(page: Page, label: string, option: string): Promise<void> {
  // Chrome draws an open list outside the page, where clicks can't reach it.
  const result = await page.waitFor(
    async () => {
      const list = await page.getByRole("combobox", { name: label });
      const found: { disabled: boolean; picked: boolean; available: string[] } =
        await page.evaluateOn(
          list,
          `function (text) {
            const options = [...this.options];
            const match = options.find((option) => option.text.trim() === text);
            if (match && !this.disabled) {
              this.value = match.value;
              this.dispatchEvent(new Event("change", { bubbles: true }));
            }
            return {
              disabled: this.disabled,
              picked: Boolean(match) && this.selectedOptions[0] === match,
              available: options.map((option) => option.text.trim()),
            };
          }`,
          option,
        );
      if (found.disabled) throw new Error(`The list "${label}" is disabled.`);
      return found;
    },
    { timeout: SELECT_TIMEOUT },
  );
  if (!result.picked) {
    throw new Error(
      `The list "${label}" has no option "${option}". It shows: ${result.available.join(", ")}.`,
    );
  }
}

/**
 * Checks a checkbox, and waits until the page has disabled the field that it rules out. The page
 * replaces the fields next to the checkbox at that point, which loses values entered earlier.
 */
export async function checkAndWait(
  page: Page,
  name: string,
  disables: { role: "textbox" | "combobox"; name: string },
): Promise<void> {
  await page.click(await page.findByRole("checkbox", { name }));
  await page.waitFor(async () => {
    const field = await page.getByRole(disables.role, { name: disables.name });
    if (!(await page.evaluateOn(field, "function () { return this.disabled; }"))) {
      throw new Error(`The checkbox "${name}" didn't disable "${disables.name}".`);
    }
  });
}

export async function submit(page: Page): Promise<void> {
  await page.click(await page.findByRole("button", { name: "Suchen" }));
}
