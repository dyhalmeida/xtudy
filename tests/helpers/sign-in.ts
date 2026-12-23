import { expect } from "vitest";
import type { Browser } from "./browser";
import type { GitHubAccount, GitHubStandIn } from "./github-stand-in";

/**
 * Signs in through the sign-in page, the GitHub stand-in and the callback,
 * like a browser would, and returns the callback's response.
 */
export async function signInWithGitHub(
  browser: Browser,
  github: GitHubStandIn,
  account: GitHubAccount,
): Promise<Response> {
  github.signInAs(account);

  const started = await browser.submitForm("/entrar", "Entrar com GitHub");
  expect(started.status).toBe(303);
  const authorizationUrl = started.headers.get("location") ?? "";

  const callbackUrl = await github.authorize(authorizationUrl);
  return browser.fetch(callbackUrl);
}
