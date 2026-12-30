import { describe, expect, it } from "vitest";
import { searchInput } from "../search/search.js";
import { readPublicationInput, toSearchInput } from "./readPublication.js";

const publication = { date: "2026-02-27", caseNumber: "1542 IN 1356/20", court: "München" };
const toSearch = (input: object) =>
  toSearchInput(readPublicationInput.parse({ ...publication, ...input }));

describe("toSearchInput", () => {
  it("searches for the case on the day", () => {
    expect(toSearch({})).toEqual({
      publishedFrom: "2026-02-27",
      publishedTo: "2026-02-27",
      caseNumber: { department: "1542", register: "IN", number: "1356", year: "20" },
    });
  });

  it("adds the court only with its state", () => {
    expect(toSearch({ state: "BY" })).toMatchObject({ state: "BY", court: "München" });
  });

  it.each([
    ["IK 920/25", { register: "IK", number: "920", year: "25" }],
    ["70a IN 209/26", { department: "70a", register: "IN", number: "209", year: "26" }],
  ])("splits the case number %s", (caseNumber, expected) => {
    const input = toSearch({ caseNumber });
    expect(input.caseNumber).toEqual(expected);
    expect(searchInput.safeParse(input).success).toBe(true);
  });
});

describe("readPublicationInput", () => {
  it("accepts a publication from the search", () => {
    const result = { ...publication, debtor: "Wirecard AG", location: null, registerEntry: null };
    expect(readPublicationInput.parse(result)).toEqual(publication);
  });

  it("rejects an incomplete case number", () => {
    expect(readPublicationInput.safeParse({ ...publication, caseNumber: "IN 12" }).success).toBe(
      false,
    );
  });
});
