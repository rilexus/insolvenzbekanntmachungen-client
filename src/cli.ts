// Runs one flow and prints its result as JSON. For the commands, see the scripts in package.json.
import { FlowError, openBrowser, openHeadlessBrowser, readPublication, search } from "./index.js";

const flows = { search, read: readPublication };

const [command = "", json] = process.argv.slice(2);
if (!Object.hasOwn(flows, command) || !json) {
  console.error(`Usage: node dist/cli.js <${Object.keys(flows).join("|")}> '<input as JSON>'`);
  process.exit(1);
}
const input = JSON.parse(json);
const headless = process.env.HEADLESS === "1";
const browser = await (headless ? openHeadlessBrowser() : openBrowser());
try {
  const result = await flows[command as keyof typeof flows](await browser.openTab(), input);
  console.log(JSON.stringify(result, null, 2));
} catch (error) {
  if (!(error instanceof FlowError)) throw error;
  console.error(error.message);
  process.exitCode = 1;
} finally {
  // Closes the tab, and quits Chrome unless a person has another page open in it.
  await (headless ? browser.quit() : browser.finish());
}
