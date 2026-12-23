import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startServer, type TestServer } from "./helpers/server";

describe("Production server", () => {
  let server: TestServer | undefined;

  beforeAll(async () => {
    server = await startServer();
  });

  afterAll(async () => {
    await server?.stop();
  });

  it("returns 200 and displays the under construction heading on the home page", async () => {
    const response = await fetch(`${server?.baseUrl}/`);
    const html = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    expect(html).toMatch(/<html[^>]* lang="pt-BR"/);
    expect(html).toMatch(/<h1[^>]*>Em construção<\/h1>/);
  });

  it("returns 404 for a route that does not exist", async () => {
    const response = await fetch(`${server?.baseUrl}/rota-que-nao-existe`);

    expect(response.status).toBe(404);
  });
});
