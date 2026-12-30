import { homedir } from "node:os";
import { join } from "node:path";
import {
  type Browser,
  type LaunchOptions as BrowserLaunchOptions,
  openBrowser as openBrowserWith,
  openHeadlessBrowser as openHeadlessBrowserWith,
} from "@rilexus/browser";

const DATA_DIR = join(homedir(), ".insolvenzbekanntmachungen-client");
const PROFILE_DIR = join(DATA_DIR, "chrome-profile");
// Separate, because a Chrome that already runs with a profile ignores new arguments.
const HEADLESS_PROFILE_DIR = join(DATA_DIR, "chrome-profile-headless");

/** The profile defaults to the client's own, in `~/.insolvenzbekanntmachungen-client`. */
export type LaunchOptions = Partial<BrowserLaunchOptions>;

/** Connects to the Chrome that runs with the client's profile, and starts it first if needed. */
export function openBrowser(options: LaunchOptions = {}): Promise<Browser> {
  return openBrowserWith({ profileDir: PROFILE_DIR, ...options });
}

/** Like `openBrowser()`, but without a window. End it with `browser.quit()`. */
export function openHeadlessBrowser(options: LaunchOptions = {}): Promise<Browser> {
  return openHeadlessBrowserWith({ profileDir: HEADLESS_PROFILE_DIR, ...options });
}
