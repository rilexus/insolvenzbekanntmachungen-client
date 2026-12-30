import { defineFlow } from "@rilexus/browser";
import { z } from "zod";
import { type SearchInput, STATES, search } from "../search/index.js";
import { readTexts } from "./text.js";

const CASE_NUMBER = /^(?:(\S.*?)\s+)?(AR|IE|IK|IN)\s+(\d{1,9})\/(\d{2})$/;

// Not strict, so that you can pass a publication from `search` as it is.
export const readPublicationInput = z.object({
  date: z.iso.date().describe("The publication date, as YYYY-MM-DD"),
  caseNumber: z
    .string()
    .trim()
    .regex(CASE_NUMBER)
    .describe("Aktenzeichen, as the search returns it, such as 1542 IN 1356/20"),
  court: z.string().trim().min(1).describe("Insolvenzgericht, as the search returns it"),
  state: z
    .enum(STATES)
    .optional()
    .describe("Bundesland of the court. Needed for consumer insolvencies older than two weeks."),
});

export type ReadPublicationInput = z.input<typeof readPublicationInput>;

export interface PublicationTexts {
  /**
   * The full texts, in the order of the site's list. Often more than one, because a court can
   * publish several texts about a case on the same day, and the list doesn't tell them apart.
   */
  texts: string[];
}

/** The search that finds the publication again. */
export function toSearchInput(input: z.output<typeof readPublicationInput>): SearchInput {
  const { date, caseNumber, court, state } = input;
  const [, department, register, number, year] = CASE_NUMBER.exec(caseNumber) ?? [];
  if (!register || !number || !year) throw new Error(`Unknown case number: ${caseNumber}`);
  return {
    publishedFrom: date,
    publishedTo: date,
    caseNumber: {
      ...(department && { department }),
      register: register as "AR" | "IE" | "IK" | "IN",
      number,
      year,
    },
    // The form offers the courts only after you pick a state.
    ...(state && { state, court }),
  };
}

/**
 * Finds a publication from `search` again, and reads its full text. The site has no lasting links to
 * the texts, so this runs a new search for the case and the day, and opens the matches.
 */
export const readPublication = defineFlow({
  name: "read_publication",
  description:
    "Reads the full text of a German insolvency announcement. Takes the date, case number, and court of a publication that the search returned. Returns all texts that the court published about the case on that day.",
  input: readPublicationInput,
  run: async (page, input, { step }): Promise<PublicationTexts> => {
    const { publications } = await search(page, toSearchInput(input));
    // Courts number their cases independently, and the search ignores a missing department.
    const rows = publications.flatMap(({ caseNumber, court }, row) =>
      caseNumber === input.caseNumber && court === input.court ? [row] : [],
    );
    if (rows.length === 0) {
      const hint = input.state ? "" : " If it's older than two weeks, set the state too.";
      throw new Error(
        `No publication of ${input.court} about ${input.caseNumber} on ${input.date}.${hint}`,
      );
    }
    return {
      texts: await step("read the texts", () => readTexts(page, rows, publications.length)),
    };
  },
});
