import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Browser } from "./helpers/browser";
import { startServer, type TestServer } from "./helpers/server";

// Preview deployments run with no database and no sign-in variables.
describe("Production server without configuration", () => {
  let server: TestServer | undefined;

  beforeAll(async () => {
    server = await startServer();
  });

  afterAll(async () => {
    await server?.stop();
  });

  it("renders the sign-in page and says sign-in is unavailable", async () => {
    const response = await fetch(`${server?.baseUrl}/entrar`);
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    expect(html).toMatch(/<html[^>]* lang="pt-BR"/);
    expect(html).toMatch(
      /<h1[^>]*>Xtudy agora e aumente seu XP<span class="text-primary">\.<\/span><\/h1>/,
    );
    expect(html).toContain("O login não está disponível neste ambiente.");
    expect(html).not.toContain("Entrar com GitHub");
  });

  it("keeps private pages closed, even with a session cookie", async () => {
    const visitor = new Browser(server?.baseUrl ?? "");
    const withoutCookie = await visitor.fetch("/");

    visitor.setCookie("better-auth.session_token", "forged.value");
    const withCookie = await visitor.fetch("/");
    const html = await withCookie.text();

    expect(withoutCookie.status).toBe(307);
    expect(withoutCookie.headers.get("location")).toMatch(/\/entrar$/);
    expect(html).not.toContain("Olá");
    expect(html).toContain("/entrar");
  });

  it("does not expose the auth API", async () => {
    const response = await fetch(`${server?.baseUrl}/api/auth/get-session`);

    expect(response.status).toBe(404);
  });
});

// A variable dropped by mistake in production must close sign-in, not open it.
describe("Production server with an incomplete configuration", () => {
  let server: TestServer | undefined;

  beforeAll(async () => {
    server = await startServer({
      env: (baseUrl) => ({
        DATABASE_URL: "postgres://nobody:nothing@127.0.0.1:1/none",
        BETTER_AUTH_URL: baseUrl,
        GITHUB_CLIENT_ID: "client-id",
        GITHUB_CLIENT_SECRET: "client-secret",
        ALLOWED_GITHUB_IDS: "1001",
      }),
    });
  });

  afterAll(async () => {
    await server?.stop();
  });

  it("disables sign-in and keeps private pages closed", async () => {
    const visitor = new Browser(server?.baseUrl ?? "");

    const signIn = await visitor.fetch("/entrar");
    visitor.setCookie("better-auth.session_token", "forged.value");
    const home = await visitor.fetch("/");
    const homeHtml = await home.text();

    expect(await signIn.text()).toContain(
      "O login não está disponível neste ambiente.",
    );
    expect(homeHtml).not.toContain("Olá");
    expect(homeHtml).toContain("/entrar");
  });
});
