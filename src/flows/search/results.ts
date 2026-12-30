/** Reading the page that a search leads to. */
import type { Page } from "@rilexus/browser";

const RESULTS_TIMEOUT = 60_000;
const COLUMNS = 6;

export interface SearchResults {
  publications: Publication[];
}

export interface Publication {
  /** As `YYYY-MM-DD`. */
  date: string;
  /** The current case number, such as `1542 IN 1356/20`. */
  caseNumber: string;
  /** The insolvency court, such as `München`. */
  court: string;
  /** The debtor: a company, or a person as `last name, first name`. */
  debtor: string;
  /** The debtor's seat or place of residence. */
  location: string | null;
  /** Such as `München, HRB 223366`. */
  registerEntry: string | null;
}

/** The site rejected the search, or found more than it shows. The message is the site's own. */
export class SearchError extends Error {
  override name = "SearchError";
}

/** What `readResults` reads from the page. */
export interface ResultsPage {
  /** Validation errors above the form. */
  errors: string[];
  /** Set when the site found more than 1,000 publications. It then shows none of them. */
  tooManyHits: string | null;
  isEmpty: boolean;
  /** The text of each cell, or null if the page has no table. */
  rows: string[][] | null;
}

// Runs in the page. Returns null until the page after the search has loaded.
const READ_PAGE = `(() => {
  const text = (element) =>
    element.textContent.replaceAll("\\u00AD", "").replace(/\\s+/g, " ").trim();
  if (document.readyState !== "complete") return null;
  const errors = [...document.querySelectorAll("#msgs_err td, #msgs_fatal tr:not(.hide) td")];
  if (errors.length === 0 && !document.getElementById("otx_zeitpunktValue")) return null;
  const tooMany = document.getElementById("otx_zuVieleTreffer");
  const table = document.getElementById("tbl_ergebnis");
  return {
    errors: errors.map(text),
    tooManyHits: tooMany && text(tooMany),
    isEmpty: text(document.getElementById("inhalt")).includes("Keine Treffer"),
    rows: table && [...table.tBodies[0].rows].map((row) => [...row.cells].map(text)),
  };
})()`;

/** Waits for the page that a click on "Suchen" leads to, and reads it. */
export async function readResults(page: Page): Promise<SearchResults> {
  const content = await page.waitFor(
    async () => {
      const result = await page.evaluate<ResultsPage | null>(READ_PAGE);
      if (!result) throw new Error("The results didn't load.");
      return result;
    },
    { timeout: RESULTS_TIMEOUT },
  );
  return parseResults(content);
}

/** @throws {SearchError} If the site rejected the search or found too much. */
export function parseResults({ errors, tooManyHits, isEmpty, rows }: ResultsPage): SearchResults {
  if (errors.length > 0) throw new SearchError(errors.join(" "));
  if (tooManyHits) throw new SearchError(tooManyHits);
  if (rows) return { publications: rows.map(parseRow) };
  if (isEmpty) return { publications: [] };
  throw new Error("The results page has an unknown format.");
}

function parseRow(cells: string[]): Publication {
  const [date = "", caseNumber, court, debtor, location, registerEntry] = cells;
  const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(date);
  if (cells.length < COLUMNS || !match || !caseNumber || !court || !debtor) {
    throw new Error(`A publication in the results has an unknown format: ${cells.join(" | ")}`);
  }
  return {
    date: `${match[3]}-${match[2]}-${match[1]}`,
    caseNumber,
    court,
    debtor,
    location: location || null,
    registerEntry: registerEntry || null,
  };
}
