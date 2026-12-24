import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startServer, type TestServer } from "./helpers/server";

describe("Brand icons", () => {
  let server: TestServer | undefined;

  beforeAll(async () => {
    server = await startServer();
  });

  afterAll(async () => {
    await server?.stop();
  });

  it("links the icons in the head, without a web manifest", async () => {
    const html = await (await fetch(`${server?.baseUrl}/entrar`)).text();
    const head = html.slice(0, html.indexOf("</head>"));

    expect(head).toMatch(/<link rel="icon" href="\/favicon\.ico[^"]*"/);
    expect(head).toMatch(
      /<link rel="icon" href="\/icon\.svg[^"]*"[^>]*type="image\/svg\+xml"/,
    );
    expect(head).toMatch(
      /<link rel="apple-touch-icon" href="\/apple-icon\.png[^"]*"/,
    );
    expect(head).not.toContain('rel="manifest"');
  });

  it.each([
    ["/icon.svg", "image/svg+xml"],
    ["/favicon.ico", "image/x-icon"],
    ["/apple-icon.png", "image/png"],
    ["/brand/xtudy-logo.svg", "image/svg+xml"],
  ])("serves %s", async (path, type) => {
    const response = await fetch(`${server?.baseUrl}${path}`);
    const body = await response.arrayBuffer();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain(type);
    expect(body.byteLength).toBeGreaterThan(0);
  });
});
