# insolvenzbekanntmachungen-client

Searches the [Insolvenzbekanntmachungen](https://neu.insolvenzbekanntmachungen.de/ap/suche.jsf), the insolvency announcements of the German courts, in a Chrome window, and reads the full text of a publication.

It uses [`@rilexus/browser`](https://github.com/rilexus/browser) to control Chrome. This is an unofficial client. It isn't affiliated with the courts or with the operator of the site.

## Before you automate searches

The site allows automated lookups only as individual queries, and doesn't offer bulk downloads. Its purpose is to check whether insolvency proceedings exist for a specific person or company. For details, see question 15 in the site's [FAQ, in German](https://neu.insolvenzbekanntmachungen.de/ap/faq.jsf). The site's `robots.txt` also disallows crawling the search pages.

The publications contain personal data, such as names and addresses. Follow data protection law when you store or share them.

## Install

The package installs from GitHub and builds itself during the installation. It needs Node.js 22.12 or later, and Google Chrome.

With pnpm, first allow the package and `@rilexus/browser` to run their builds in your project's `package.json`:

```json
{
  "pnpm": {
    "onlyBuiltDependencies": ["@rilexus/browser", "insolvenzbekanntmachungen-client"]
  }
}
```

Then install it:

```sh
pnpm add github:rilexus/insolvenzbekanntmachungen-client#v0.1.1
```

## Usage

```ts
import { openBrowser, readPublication, search } from "insolvenzbekanntmachungen-client";

const browser = await openBrowser();
const page = await browser.newTab();

const { publications } = await search(page, {
  companyOrLastName: "Wirecard*",
  publishedFrom: "2020-01-01",
});
for (const { date, caseNumber, debtor } of publications) console.log(date, caseNumber, debtor);

const [latest] = publications;
if (latest) {
  const { texts } = await readPublication(page, latest);
  console.log(texts.join("\n\n"));
}

await browser.close(); // Disconnects. Chrome and the tab stay open.
```

From the command line, clone this repository, and pass the same input as JSON. The results go to stdout as JSON, and the progress goes to stderr:

```sh
pnpm install
pnpm search '{"companyOrLastName":"Wirecard*","publishedFrom":"2020-01-01"}'
pnpm read '{"date":"2026-02-27","caseNumber":"1542 IN 1356/20","court":"München"}'
```

## Search

`search` fills in the search form, clicks **Suchen**, and returns the list of publications. Set at least one field other than `publishedFrom`, `publishedTo`, and `wildcard`.

| Field               | Form field                                                                                                       |
| ------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `state`             | Bundesland, as a code such as `BY`. For all codes, see `STATES`.                                                 |
| `court`             | Gericht, such as `München`. Needs `state`.                                                                       |
| `publishedFrom`     | Von, as `YYYY-MM-DD`. The default is two weeks ago.                                                              |
| `publishedTo`       | Bis, as `YYYY-MM-DD`. The default is today. Needs `publishedFrom`.                                               |
| `wildcard`          | Wildcard: `*`, `+`, `%`, or `#`. The default is `*`.                                                             |
| `companyOrLastName` | Firma/Nachname                                                                                                   |
| `firstName`         | Vorname                                                                                                          |
| `location`          | Sitz/Wohnsitz                                                                                                    |
| `caseNumber`        | Aktenzeichen, as `{ department, register, number, year }`. `department` is optional. `year` has two digits.      |
| `subject`           | Gegenstand der Veröffentlichung, such as `Eröffnungen`. For all subjects, see `SUBJECTS`.                        |
| `registerEntry`     | Registereintrag, as `{ court, type, number }`, or as `{ foreign: true, number }` for a register outside Germany. |

For a case number that has no department, set `withoutDepartment: true` in `caseNumber`. For the courts, use the exact text from the form. If there's no match, the error lists the options that the form shows.

Each entry in `publications` has the following fields:

| Field           | Value                                                       |
| --------------- | ----------------------------------------------------------- |
| `date`          | The publication date, as `YYYY-MM-DD`.                      |
| `caseNumber`    | The current case number, such as `1542 IN 1356/20`.         |
| `court`         | The insolvency court, such as `München`.                    |
| `debtor`        | The company, or the person's last name and first name.      |
| `location`      | The seat or place of residence, or null.                    |
| `registerEntry` | The register entry, such as `München, HRB 223366`, or null. |

The site has the following rules for searches:

- **Names must match completely.** `Wirecard` finds nothing, but `Wirecard*` does.
- **Older consumer insolvencies need more input.** After two weeks, the site finds them only if you set `state`, `court`, and at least one of `companyOrLastName`, `location`, and `caseNumber`.
- **The site shows at most 1,000 matches.** If a search finds more, the flow fails with the site's message. A search for a single day has no limit.

## Read the full text

`readPublication` takes a publication from `search`, or its `date`, `caseNumber`, and `court`. It returns `texts`, a list of the full texts.

The site has no lasting links to the texts, so the flow runs a new search for the case and the day, and opens each match.

- **There can be several texts.** Courts often publish more than one text about a case on the same day, and the list doesn't tell them apart. The flow returns all of them.
- **Consumer insolvencies older than two weeks need the state.** The search results don't include it, so add it yourself: `{ ...publication, state: "BY" }`.
- **The texts are unedited.** They keep the site's line breaks, and the lines with `|` between sections.

## Run without a window

To run a command in headless Chrome, set `HEADLESS=1`:

```sh
HEADLESS=1 pnpm search '{"companyOrLastName":"Wirecard*"}'
```

The command quits Chrome at the end. Run one headless command at a time, because the first one to finish quits Chrome for the others.

In code, call `openHeadlessBrowser()` instead of `openBrowser()`. At the end, call `browser.quit()`, because `browser.close()` only disconnects and leaves Chrome running in the background.

## Errors and limits

- A flow that fails throws a `FlowError`. If the site rejects a search or finds too many matches, its `cause` is a `SearchError` with the site's message.
- Chrome uses its own profiles in `~/.insolvenzbekanntmachungen-client`. To use another Chromium browser, set `CHROME_PATH`.
- A redesign of the site can break the flows.

## Scripts

| Command              | Description                                                                  |
| -------------------- | ---------------------------------------------------------------------------- |
| `pnpm search`        | Builds the project and runs one search.                                      |
| `pnpm read`          | Builds the project and reads one publication's texts.                        |
| `pnpm build`         | Compiles `src` to `dist`.                                                    |
| `pnpm check`         | Runs lint, type check, and tests.                                            |
| `pnpm release patch` | Releases a new version. See [Release a new version](#release-a-new-version). |

## Release a new version

Versions follow [semantic versioning](https://semver.org). Choose the part of the version to increase by what changed for people who use the package:

| Part    | Use it for                                                                                 |
| ------- | ------------------------------------------------------------------------------------------ |
| `patch` | Fixes that don't change the input or the output, such as after the portal changes a page.  |
| `minor` | New flows, options, or output fields. Before version 1.0.0, also breaking changes.         |
| `major` | Breaking changes, such as a renamed or removed field. From 0.x, it releases version 1.0.0. |

Commit your changes on `main`, then run the command with that part:

```sh
pnpm release patch # Or minor, or major.
```

The command stops if you have uncommitted changes, if `origin/main` has commits that you don't have, or if `pnpm check` fails. Otherwise, it updates the version in `package.json` and in the install instructions of this README, commits the changes, adds a tag such as `v0.1.1`, and pushes the commit and the tag to GitHub.

Projects that pin a version keep it until you change the tag in their `package.json`.

## License

[MIT](LICENSE)
