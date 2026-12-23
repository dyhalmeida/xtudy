import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";
import { Browser } from "./helpers/browser";
import {
  type GitHubAccount,
  type GitHubStandIn,
  startGitHubStandIn,
} from "./helpers/github-stand-in";
import { startServer, type TestServer } from "./helpers/server";

const ana: GitHubAccount = {
  id: 1001,
  login: "Ana-Souza",
  name: "Ana Souza",
  email: "ana@example.com",
};
const bruno: GitHubAccount = {
  id: 1002,
  login: "bruno-lima",
  name: "Bruno Lima",
  email: "bruno@example.com",
};
const carla: GitHubAccount = {
  id: 1003,
  login: "carla-dias",
  name: "Carla Dias",
  email: "carla@example.com",
};

const secret = randomBytes(32).toString("base64");

/**
 * Signs in through the sign-in page, the GitHub stand-in and the callback,
 * like a browser would, and returns the callback's response.
 */
async function signInWithGitHub(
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

function sessionCookieOf(browser: Browser): string | undefined {
  return browser.cookieNames().find((name) => name.endsWith("session_token"));
}

describe("Sign-in with GitHub", () => {
  let github: GitHubStandIn;
  let server: TestServer;
  const env =
    (accessList: string) =>
    (baseUrl: string): Record<string, string> => ({
      ...github.serverEnv,
      DATABASE_URL: inject("databaseUrl"),
      BETTER_AUTH_SECRET: secret,
      BETTER_AUTH_URL: baseUrl,
      ALLOWED_GITHUB_IDS: accessList,
    });

  beforeAll(async () => {
    github = await startGitHubStandIn();
    server = await startServer({ env: env(`${ana.id}, ${bruno.id}`) });
  });

  afterAll(async () => {
    await server?.stop();
    await github?.stop();
  });

  it("lets a listed account sign in, keeps its session, and signs it out", async () => {
    const browser = new Browser(server.baseUrl);

    const callback = await signInWithGitHub(browser, github, ana);

    expect(callback.status).toBe(302);
    expect(callback.headers.get("location")).toBe("/");
    const sessionCookie = callback.headers
      .getSetCookie()
      .find((cookie) => cookie.includes("session_token="));
    expect(sessionCookie).toMatch(/HttpOnly/i);
    // A persistent cookie, not one that ends with the browser session.
    expect(sessionCookie).toMatch(/Max-Age=\d{6,}/);

    const home = await browser.fetch("/");
    expect(home.status).toBe(200);
    expect(await home.text()).toContain("Olá, <!-- -->Ana Souza<!-- -->!");

    const signOut = await browser.submitForm("/", "Sair");
    expect(signOut.status).toBe(303);
    expect(signOut.headers.get("location")).toBe("/entrar");
    expect(sessionCookieOf(browser)).toBeUndefined();

    const afterSignOut = await browser.fetch("/");
    expect(afterSignOut.status).toBe(307);
    expect(afterSignOut.headers.get("location")).toMatch(/\/entrar$/);
  });

  it("shows a restricted-access notice to an account outside the list and gives it no session", async () => {
    const browser = new Browser(server.baseUrl);

    const callback = await signInWithGitHub(browser, github, carla);

    expect(callback.status).toBe(302);
    const location = new URL(
      callback.headers.get("location") ?? "",
      server.baseUrl,
    );
    expect(location.pathname).toBe("/entrar");
    expect(location.searchParams.get("error")).toBe("access_restricted");
    expect(sessionCookieOf(browser)).toBeUndefined();

    const notice = await browser.fetch(
      `${location.pathname}${location.search}`,
    );
    const html = await notice.text();
    expect(notice.status).toBe(200);
    expect(html).toContain("Acesso restrito");
    expect(html).toContain("não está na lista de acesso");

    const home = await browser.fetch("/");
    expect(home.status).toBe(307);
  });

  it("sends signed-out visitors from private pages to the sign-in page", async () => {
    const visitor = new Browser(server.baseUrl);

    const home = await visitor.fetch("/");
    expect(home.status).toBe(307);
    expect(home.headers.get("location")).toMatch(/\/entrar$/);

    const unknown = await visitor.fetch("/rota-que-nao-existe");
    expect(unknown.status).toBe(307);

    const signOutAction = await visitor.fetch("/", {
      method: "POST",
      body: new FormData(),
      headers: { origin: server.baseUrl },
    });
    expect(signOutAction.status).toBe(307);
  });

  it("shows no private content to a visitor with a forged session cookie", async () => {
    const visitor = new Browser(server.baseUrl);
    visitor.setCookie("better-auth.session_token", "forged.value");

    const home = await visitor.fetch("/");
    const html = await home.text();

    expect(html).not.toContain("Olá");
    expect(html).not.toContain("Sair");
    expect(html).toContain("/entrar");
  });

  it("returns 404 to a signed-in Learner for a route that does not exist", async () => {
    const browser = new Browser(server.baseUrl);
    await signInWithGitHub(browser, github, bruno);

    const response = await browser.fetch("/rota-que-nao-existe");

    expect(response.status).toBe(404);
  });

  it("refuses an account that took over the login of a listed account", async () => {
    const browser = new Browser(server.baseUrl);
    const impostor: GitHubAccount = { ...carla, login: ana.login };

    const callback = await signInWithGitHub(browser, github, impostor);

    expect(callback.headers.get("location")).toContain(
      "error=access_restricted",
    );
    expect(sessionCookieOf(browser)).toBeUndefined();
  });

  it("keeps the session across a server restart and ends it once the account leaves the list", async () => {
    const browser = new Browser(server.baseUrl);
    await signInWithGitHub(browser, github, bruno);
    const port = server.port;
    await server.stop();

    server = await startServer({ port, env: env(`${ana.id}, ${bruno.id}`) });
    const afterRestart = await browser.fetch("/");
    expect(afterRestart.status).toBe(200);
    expect(await afterRestart.text()).toContain("Bruno Lima");

    await server.stop();
    server = await startServer({ port, env: env(String(ana.id)) });
    const afterRemoval = await browser.fetch("/");
    const html = await afterRemoval.text();
    expect(html).not.toContain("Bruno Lima");
    expect(html).toContain("/entrar");

    const signInAgain = await signInWithGitHub(browser, github, bruno);
    expect(signInAgain.headers.get("location")).toContain(
      "error=access_restricted",
    );

    // Listing the account again does not revive the session it had.
    await server.stop();
    server = await startServer({ port, env: env(`${ana.id}, ${bruno.id}`) });
    const afterRelisting = await browser.fetch("/");
    expect(await afterRelisting.text()).not.toContain("Bruno Lima");
  });
});
