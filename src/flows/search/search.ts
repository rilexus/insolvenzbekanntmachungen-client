import { defineFlow } from "@rilexus/browser";
import { z } from "zod";
import { checkAndWait, fillDate, fillText, pickOption, submit, waitForForm } from "./form.js";
import { readResults } from "./results.js";

const SEARCH_URL = "https://neu.insolvenzbekanntmachungen.de/ap/suche.jsf";

const STATE_NAMES = {
  BW: "Baden-Württemberg",
  BY: "Bayern",
  BE: "Berlin",
  BB: "Brandenburg",
  HB: "Bremen",
  HH: "Hamburg",
  HE: "Hessen",
  MV: "Mecklenburg-Vorpommern",
  NI: "Niedersachsen",
  NW: "Nordrhein-Westfalen",
  RP: "Rheinland-Pfalz",
  SL: "Saarland",
  SN: "Sachsen",
  ST: "Sachsen-Anhalt",
  SH: "Schleswig-Holstein",
  TH: "Thüringen",
} as const;

export const STATES = Object.keys(STATE_NAMES) as (keyof typeof STATE_NAMES)[];

/** What a publication can be about, as the form lists it. */
export const SUBJECTS = [
  "Abweisungen mangels Masse",
  "Entscheidungen im Restschuldbefreiungsverfahren",
  "Entscheidungen im Verfahren",
  "Entscheidungen nach Aufhebung des Verfahrens",
  "Eröffnungen",
  "Sicherungsmaßnahmen",
  "Sonstiges",
  "Verteilungsverzeichnisse (§ 188 InsO) d. Verw./Treuh.",
  "Überwachte Insolvenzpläne",
] as const;

const WILDCARDS = ["*", "+", "%", "#"] as const;

const text = z.string().trim().min(1);
const name = z.string().trim().min(2);

const caseNumber = z
  .strictObject({
    department: text.max(15).optional().describe("Abteilung, such as 1542"),
    withoutDepartment: z.boolean().default(false).describe("The case number has no Abteilung"),
    register: z.enum(["AR", "IE", "IK", "IN"]).describe("Registerzeichen"),
    number: z
      .string()
      .regex(/^\d{1,9}$/)
      .describe("laufende Nummer"),
    year: z
      .string()
      .regex(/^\d{2}$/)
      .describe("The last two digits of the year"),
  })
  .refine(({ department, withoutDepartment }) => !(department && withoutDepartment), {
    message: "Set department or withoutDepartment, not both.",
  });

const registerEntry = z.union([
  z.strictObject({
    court: text.describe("Registergericht, exactly as the form lists it"),
    type: z.enum(["GnR", "GsR", "HRA", "HRB", "PR", "VR"]).describe("Registerart"),
    number: text.max(80).describe("Registernummer"),
  }),
  z.strictObject({
    foreign: z.literal(true).describe("The register is outside Germany"),
    number: text.max(80).describe("The register's name and number"),
  }),
]);

export const searchInput = z
  .strictObject({
    state: z.enum(STATES).optional().describe("Bundesland"),
    court: text
      .optional()
      .describe("Insolvenzgericht, exactly as the form lists it. Needs a state."),
    publishedFrom: z.iso
      .date()
      .optional()
      .describe("First publication date, as YYYY-MM-DD. By default, two weeks ago."),
    publishedTo: z.iso
      .date()
      .optional()
      .describe("Last publication date, as YYYY-MM-DD. By default, today. Needs publishedFrom."),
    wildcard: z
      .enum(WILDCARDS)
      .default("*")
      .describe("The character that stands for any text in the names and the location"),
    companyOrLastName: name
      .max(1000)
      .optional()
      .describe("Firma/Nachname. Must match completely, so add a wildcard, such as Wirecard*."),
    firstName: name.max(255).optional().describe("Vorname. Can contain wildcards."),
    location: name.max(255).optional().describe("Sitz/Wohnsitz. Can contain wildcards."),
    caseNumber: caseNumber.optional().describe("Aktenzeichen"),
    subject: z.enum(SUBJECTS).optional().describe("Gegenstand der Veröffentlichung"),
    registerEntry: registerEntry.optional().describe("Registereintrag"),
  })
  .refine(({ state, court }) => !court || state, { message: "Set the state of the court." })
  // The site finds nothing, without an error, if this date is before its default first date.
  .refine(({ publishedFrom, publishedTo }) => !publishedTo || publishedFrom, {
    message: "Set publishedFrom too.",
  })
  .refine(
    ({ publishedFrom, publishedTo }) =>
      !publishedFrom || !publishedTo || publishedFrom <= publishedTo,
    { message: "publishedFrom must not be after publishedTo." },
  )
  .refine(
    ({ wildcard: _, publishedFrom: __, publishedTo: ___, ...criteria }) =>
      Object.values(criteria).some((value) => value !== undefined),
    { message: "Set at least one search criterion besides the dates." },
  );

export type SearchInput = z.input<typeof searchInput>;

/**
 * Fills in the search form, clicks "Suchen", and reads the list of publications. It doesn't open
 * their texts, and leaves the tab open on the results.
 *
 * The site finds consumer insolvencies older than two weeks only if you set the state, the court,
 * and a last name, location, or case number. It allows automated lookups one at a time, not bulk
 * downloads: https://neu.insolvenzbekanntmachungen.de/ap/faq.jsf.
 */
export const search = defineFlow({
  name: "search",
  description:
    "Searches the German insolvency announcements (Insolvenzbekanntmachungen) and returns the matching publications.",
  input: searchInput,
  run: async (page, input, { step }) => {
    await step("open the search form", async () => {
      await page.navigate(SEARCH_URL);
      await waitForForm(page);
    });

    const { state, court, publishedFrom, publishedTo, caseNumber, subject, registerEntry } = input;
    if (state) {
      await step("pick Bundesland", () => pickOption(page, "Bundesland", STATE_NAMES[state]));
    }
    if (court) await step("pick Gericht", () => pickOption(page, "Gericht", court));
    if (publishedFrom) await step("enter Von", () => fillDate(page, "Von", publishedFrom));
    if (publishedTo) await step("enter Bis", () => fillDate(page, "Bis", publishedTo));

    await step("pick Wildcard", () => pickOption(page, "Wildcard", input.wildcard));
    const texts = {
      "Firma/Nachname": input.companyOrLastName,
      Vorname: input.firstName,
      "Sitz/Wohnsitz": input.location,
    };
    for (const [label, value] of Object.entries(texts)) {
      if (value) await step(`enter ${label}`, () => fillText(page, label, value));
    }

    if (caseNumber) {
      await step("enter Aktenzeichen", async () => {
        const { department, withoutDepartment, register, number, year } = caseNumber;
        if (withoutDepartment) {
          await checkAndWait(page, "Aktenzeichen hat keine Abteilung", {
            role: "textbox",
            name: "Abteilung",
          });
        }
        if (department) await fillText(page, "Abteilung", department);
        await pickOption(page, "Register", register);
        await fillText(page, "laufende Nummer", number);
        await fillText(page, "Jahr", year);
      });
    }
    if (subject) {
      await step("pick Gegenstand", () =>
        pickOption(page, "Gegenstand der Veröffentlichung", subject),
      );
    }
    if (registerEntry) {
      await step("enter Registereintrag", async () => {
        if ("foreign" in registerEntry) {
          await checkAndWait(page, "Registereintrag außerhalb Deutschlands", {
            role: "combobox",
            name: "Registergericht",
          });
        } else {
          await pickOption(page, "Registergericht", registerEntry.court);
          await pickOption(page, "Registerart", registerEntry.type);
        }
        await fillText(page, "Registernummer", registerEntry.number);
      });
    }

    await step('click "Suchen"', () => submit(page));
    return step("read the results", () => readResults(page));
  },
});
