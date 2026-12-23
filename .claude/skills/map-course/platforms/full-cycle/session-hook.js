// Full Cycle session hook. Pass this file's content as `initScript` to
// `navigate_page` when opening the catalog URL. It runs before the platform's
// own scripts, notes the `Authorization` header the platform sends to its API,
// and keeps it inside this closure: no global, no storage, no return value
// ever exposes it. `window.__xtudyRead(path)` then reads the API with it and
// returns the parsed JSON; its errors carry only the status and the path.
(() => {
  const API = "https://portal.fullcycle.com.br/api";
  let authorization = null;
  const keep = (value) => {
    if (typeof value === "string" && /^Bearer\s+\S/.test(value)) {
      authorization = value;
    }
  };

  const setRequestHeader = XMLHttpRequest.prototype.setRequestHeader;
  XMLHttpRequest.prototype.setRequestHeader = function (name, value) {
    if (String(name).toLowerCase() === "authorization") keep(value);
    return setRequestHeader.apply(this, arguments);
  };

  const pageFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    try {
      const headers = new Headers(
        (init && init.headers) ||
          (input instanceof Request ? input.headers : undefined),
      );
      keep(headers.get("authorization"));
    } catch (_) {
      // Never let the hook break the platform's own requests.
    }
    return pageFetch(input, init);
  };

  Object.defineProperty(window, "__xtudyHasSession", {
    get: () => authorization !== null,
  });
  Object.defineProperty(window, "__xtudyRead", {
    value: async (path) => {
      if (authorization === null) throw new Error("No session captured yet");
      const response = await pageFetch(API + path, {
        headers: { Authorization: authorization, Accept: "application/json" },
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} on ${path.split("?")[0]}`);
      }
      return response.json();
    },
  });
})();
