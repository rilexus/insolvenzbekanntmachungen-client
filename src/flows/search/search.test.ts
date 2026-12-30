import { describe, expect, it } from "vitest";
import { searchInput } from "./search.js";

const messages = (input: unknown) =>
  searchInput.safeParse(input).error?.issues.map(({ message }) => message);
const isValid = (input: unknown) => searchInput.safeParse(input).success;

describe("searchInput", () => {
  it("trims text and fills in the wildcard", () => {
    expect(searchInput.parse({ companyOrLastName: " Wirecard* " })).toEqual({
      companyOrLastName: "Wirecard*",
      wildcard: "*",
    });
  });

  it.each([{}, { wildcard: "+" }, { publishedFrom: "2026-01-01" }])(
    "rejects %j as too broad",
    (input) => {
      expect(messages(input)).toEqual(["Set at least one search criterion besides the dates."]);
    },
  );

  it("needs a state for a court", () => {
    expect(messages({ court: "München" })).toEqual(["Set the state of the court."]);
    expect(isValid({ state: "BY", court: "München" })).toBe(true);
  });

  it("rejects reversed and invalid dates", () => {
    const base = { state: "BY" };
    expect(messages({ ...base, publishedFrom: "2026-02-01", publishedTo: "2026-01-01" })).toEqual([
      "publishedFrom must not be after publishedTo.",
    ]);
    expect(isValid({ ...base, publishedFrom: "2026-02-30" })).toBe(false);
  });

  it("needs a first date for a last date", () => {
    expect(messages({ state: "BY", publishedTo: "2026-01-01" })).toEqual([
      "Set publishedFrom too.",
    ]);
  });

  it("needs a complete case number", () => {
    const complete = { register: "IN", number: "1356", year: "20" };
    expect(isValid({ caseNumber: complete })).toBe(true);
    expect(isValid({ caseNumber: { ...complete, year: undefined } })).toBe(false);
    expect(isValid({ caseNumber: { ...complete, year: "2020" } })).toBe(false);
    expect(
      messages({ caseNumber: { ...complete, department: "1542", withoutDepartment: true } }),
    ).toEqual(["Set department or withoutDepartment, not both."]);
  });

  it("needs a court and a type for a German register entry only", () => {
    expect(isValid({ registerEntry: { number: "223366" } })).toBe(false);
    expect(isValid({ registerEntry: { court: "München", type: "HRB", number: "223366" } })).toBe(
      true,
    );
    expect(isValid({ registerEntry: { foreign: true, number: "FN 1234" } })).toBe(true);
  });
});
