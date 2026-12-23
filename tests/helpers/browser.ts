/**
 * A minimal browser without JavaScript: it keeps cookies, does not follow
 * redirects on its own, and submits server-action forms the way a browser does
 * before hydration.
 */
export class Browser {
  private readonly cookies = new Map<string, string>();

  constructor(readonly baseUrl: string) {}

  hasCookie(name: string): boolean {
    return this.cookies.has(name);
  }

  cookieNames(): string[] {
    return [...this.cookies.keys()];
  }

  /** Copies this browser's cookies, as if the same browser came back later. */
  clone(baseUrl = this.baseUrl): Browser {
    const copy = new Browser(baseUrl);
    for (const [name, value] of this.cookies) copy.cookies.set(name, value);
    return copy;
  }

  setCookie(name: string, value: string): void {
    this.cookies.set(name, value);
  }

  async fetch(target: string, init: RequestInit = {}): Promise<Response> {
    const url = new URL(target, this.baseUrl);
    const headers = new Headers(init.headers);
    if (url.origin === new URL(this.baseUrl).origin && this.cookies.size > 0) {
      headers.set(
        "cookie",
        [...this.cookies].map(([name, value]) => `${name}=${value}`).join("; "),
      );
    }

    const response = await fetch(url, {
      ...init,
      headers,
      redirect: "manual",
    });
    this.storeCookies(response);
    return response;
  }

  /**
   * Submits the form on `page` whose submit button reads `buttonText`, the way
   * a browser does before JavaScript loads.
   */
  async submitForm(page: string, buttonText: string): Promise<Response> {
    const html = await (await this.fetch(page)).text();
    const form = [...html.matchAll(/<form\b[^>]*>([\s\S]*?)<\/form>/g)].find(
      ([, body]) => body?.includes(`>${buttonText}</button>`),
    );
    if (!form?.[1]) throw new Error(`No form with "${buttonText}" on ${page}`);

    const body = new FormData();
    for (const [, name] of form[1].matchAll(
      /<input[^>]*type="hidden"[^>]*name="([^"]+)"/g,
    )) {
      if (name) body.append(name, "");
    }

    return this.fetch(page, {
      method: "POST",
      body,
      headers: { origin: new URL(this.baseUrl).origin },
    });
  }

  private storeCookies(response: Response): void {
    for (const header of response.headers.getSetCookie()) {
      const [pair = "", ...attributes] = header.split(";");
      const separator = pair.indexOf("=");
      const name = pair.slice(0, separator).trim();
      const value = pair.slice(separator + 1).trim();
      const expired = attributes.some((attribute) => {
        const [key = "", attributeValue = ""] = attribute.trim().split("=");
        if (key.toLowerCase() === "max-age") return Number(attributeValue) <= 0;
        if (key.toLowerCase() === "expires") {
          return new Date(attributeValue).getTime() <= Date.now();
        }
        return false;
      });

      if (expired || value === "") this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
  }
}
