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

  /**
   * Submits the form on `page` that holds a button with this accessible name
   * or text, sending the values the page gave its fields, as a browser does.
   * `fields` adds to them or replaces them, which is how a test makes a form
   * name something its page never offered.
   */
  async submitFormWith(
    page: string,
    buttonLabel: string,
    fields: Record<string, string | string[]> = {},
  ): Promise<Response> {
    const html = await (await this.fetch(page)).text();
    const form = [...html.matchAll(/<form\b[^>]*>([\s\S]*?)<\/form>/g)].find(
      ([, body]) =>
        body?.includes(`aria-label="${buttonLabel}"`) ||
        body?.includes(`>${buttonLabel}</button>`),
    );
    if (!form?.[1]) throw new Error(`No form "${buttonLabel}" on ${page}`);

    const values = new Map<string, string[]>();
    for (const [tag] of form[1].matchAll(/<input\b[^>]*>/g)) {
      const name = attributeOf(tag, "name");
      const type = attributeOf(tag, "type") ?? "text";
      if (!name) continue;
      const value = attributeOf(tag, "value") ?? "";
      // Hidden, text and number fields travel with the value the page gave;
      // radios and checkboxes only when the page checked them.
      if (["hidden", "text", "number"].includes(type)) {
        values.set(name, [value]);
      } else if (
        ["radio", "checkbox"].includes(type) &&
        /\schecked[\s=>/]/.test(tag)
      ) {
        values.set(name, [...(values.get(name) ?? []), value]);
      }
    }
    for (const [name, value] of Object.entries(fields)) {
      values.set(name, Array.isArray(value) ? value : [value]);
    }

    const body = new FormData();
    for (const [name, list] of values) {
      for (const value of list) body.append(name, value);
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

function attributeOf(tag: string, name: string): string | undefined {
  const match = tag.match(new RegExp(`\\s${name}="([^"]*)"`));
  return match?.[1]
    ?.replaceAll("&quot;", '"')
    .replaceAll("&#x27;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
}
