// Test-only. Loaded into the Next.js server under test with
// `NODE_OPTIONS=--import`, it sends the server's requests for GitHub's OAuth
// and API endpoints to the local stand-in at GITHUB_STAND_IN_URL instead.
// The app itself has no switch for this and always talks to github.com.

const standIn = process.env.GITHUB_STAND_IN_URL;

if (standIn) {
  const prefixes = new Map([
    ["github.com", ""],
    ["api.github.com", "/api"],
  ]);
  const originalFetch = globalThis.fetch;

  globalThis.fetch = (input, init) => {
    const isRequest = input instanceof Request;
    const url = new URL(isRequest ? input.url : String(input));
    const prefix = prefixes.get(url.hostname);

    if (url.protocol !== "https:" || prefix === undefined) {
      return originalFetch(input, init);
    }

    const target = new URL(`${prefix}${url.pathname}${url.search}`, standIn);
    return originalFetch(isRequest ? new Request(target, input) : target, init);
  };
}
