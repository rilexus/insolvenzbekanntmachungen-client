import { describe, expect, it } from "vitest";
import { parseResults, type ResultsPage, SearchError } from "./results.js";

const page = (content: Partial<ResultsPage>): ResultsPage => ({
  errors: [],
  tooManyHits: null,
  isEmpty: false,
  rows: null,
  ...content,
});
const row = ["27.02.2026", "1542 IN 1356/20", "München", "Wirecard Global Sales GmbH"];

describe("parseResults", () => {
  it("reads publications", () => {
    const rows = [
      [...row, "Aschheim", "München, HRB 223366", ""],
      [...row, "", "", ""],
    ];
    const publication = {
      date: "2026-02-27",
      caseNumber: "1542 IN 1356/20",
      court: "München",
      debtor: "Wirecard Global Sales GmbH",
    };
    expect(parseResults(page({ rows }))).toEqual({
      publications: [
        { ...publication, location: "Aschheim", registerEntry: "München, HRB 223366" },
        { ...publication, location: null, registerEntry: null },
      ],
    });
  });

  it("returns an empty list when nothing matches", () => {
    expect(parseResults(page({ isEmpty: true }))).toEqual({ publications: [] });
  });

  it("throws the site's message for a rejected or too broad search", () => {
    expect(() => parseResults(page({ errors: ["Fehler in Feld"] }))).toThrow(SearchError);
    expect(() => parseResults(page({ tooManyHits: "zu viele Treffer" }))).toThrow(
      "zu viele Treffer",
    );
  });

  it("throws for an unknown page or row", () => {
    expect(() => parseResults(page({}))).toThrow("unknown format");
    expect(() => parseResults(page({ rows: [["x"]] }))).toThrow("unknown format");
  });
});
