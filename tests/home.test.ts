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
    expect(html).toMatch(/<h1[^>]*>Entrar no Xtudy<\/h1>/);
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
