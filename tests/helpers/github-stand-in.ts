import { createHash, randomBytes } from "node:crypto";
import { once } from "node:events";
import http from "node:http";
import type net from "node:net";
import path from "node:path";
import { pathToFileURL } from "node:url";

const HOST = "127.0.0.1";

export type GitHubAccount = {
  id: number;
  login: string;
  name: string | null;
  email: string;
};

type Grant = {
  account: GitHubAccount;
  redirectUri: string;
  codeChallenge: string | null;
};

export type GitHubStandIn = {
  url: string;
  clientId: string;
  clientSecret: string;
  /** Environment that makes a server started by the tests use this stand-in. */
  serverEnv: Record<string, string>;
  /** The account that approves the next authorization, as if signed in on GitHub. */
  signInAs: (account: GitHubAccount) => void;
  /** Follows a github.com authorization URL and returns where GitHub sends the browser back. */
  authorize: (authorizationUrl: string) => Promise<string>;
  stop: () => Promise<void>;
};

const preloadUrl = pathToFileURL(
  path.resolve("tests/helpers/github-stand-in-preload.mjs"),
).href;

function sendJson(
  response: http.ServerResponse,
  status: number,
  body: unknown,
): void {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(body));
}

async function readBody(request: http.IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks).toString();
}

function readClientCredentials(
  request: http.IncomingMessage,
  form: URLSearchParams,
): { id: string | null; secret: string | null } {
  const header = request.headers.authorization;
  if (header?.startsWith("Basic ")) {
    const [id, secret] = Buffer.from(header.slice(6), "base64")
      .toString()
      .split(":")
      .map((part) => decodeURIComponent(part));
    return { id: id ?? null, secret: secret ?? null };
  }
  return { id: form.get("client_id"), secret: form.get("client_secret") };
}

function challengeOf(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url");
}

/**
 * A local stand-in for the parts of GitHub that OAuth sign-in uses: the
 * authorization page, the token exchange, `/user` and `/user/emails`. It checks
 * the client credentials, redirect URI, state round-trip and PKCE like GitHub.
 */
export async function startGitHubStandIn(): Promise<GitHubStandIn> {
  const clientId = `stand-in-client-${randomBytes(4).toString("hex")}`;
  const clientSecret = randomBytes(20).toString("hex");
  const grants = new Map<string, Grant>();
  const tokens = new Map<string, GitHubAccount>();
  let signedInAccount: GitHubAccount | null = null;

  const server = http.createServer(async (request, response) => {
    const url = new URL(request.url ?? "/", `http://${HOST}`);

    if (request.method === "GET" && url.pathname === "/login/oauth/authorize") {
      const redirectUri = url.searchParams.get("redirect_uri");
      const state = url.searchParams.get("state");
      if (url.searchParams.get("client_id") !== clientId || !redirectUri) {
        return sendJson(response, 400, { error: "invalid_client" });
      }
      if (!signedInAccount) {
        return sendJson(response, 401, { error: "not_signed_in" });
      }
      const code = randomBytes(10).toString("hex");
      grants.set(code, {
        account: signedInAccount,
        redirectUri,
        codeChallenge: url.searchParams.get("code_challenge"),
      });
      const callback = new URL(redirectUri);
      callback.searchParams.set("code", code);
      if (state) callback.searchParams.set("state", state);
      response.writeHead(302, { location: callback.toString() });
      return response.end();
    }

    if (
      request.method === "POST" &&
      url.pathname === "/login/oauth/access_token"
    ) {
      const form = new URLSearchParams(await readBody(request));
      const client = readClientCredentials(request, form);
      const code = form.get("code") ?? "";
      const grant = grants.get(code);
      grants.delete(code);

      if (client.id !== clientId || client.secret !== clientSecret) {
        return sendJson(response, 200, {
          error: "incorrect_client_credentials",
        });
      }
      const verifier = form.get("code_verifier");
      const pkceFails =
        grant?.codeChallenge != null &&
        (!verifier || challengeOf(verifier) !== grant.codeChallenge);
      if (
        !grant ||
        grant.redirectUri !== form.get("redirect_uri") ||
        pkceFails
      ) {
        return sendJson(response, 200, { error: "bad_verification_code" });
      }

      const accessToken = `gho_${randomBytes(16).toString("hex")}`;
      tokens.set(accessToken, grant.account);
      return sendJson(response, 200, {
        access_token: accessToken,
        token_type: "bearer",
        scope: "read:user,user:email",
      });
    }

    const token = request.headers.authorization?.replace(/^Bearer /, "") ?? "";
    const account = tokens.get(token);

    if (request.method === "GET" && url.pathname === "/api/user") {
      if (!account)
        return sendJson(response, 401, { message: "Bad credentials" });
      return sendJson(response, 200, {
        id: account.id,
        login: account.login,
        name: account.name,
        email: null,
        avatar_url: `https://avatars.githubusercontent.com/u/${account.id}`,
      });
    }

    if (request.method === "GET" && url.pathname === "/api/user/emails") {
      if (!account)
        return sendJson(response, 401, { message: "Bad credentials" });
      return sendJson(response, 200, [
        {
          email: account.email,
          primary: true,
          verified: true,
          visibility: "private",
        },
      ]);
    }

    sendJson(response, 404, { message: "Not Found" });
  });

  server.listen(0, HOST);
  await once(server, "listening");
  const { port } = server.address() as net.AddressInfo;
  const url = `http://${HOST}:${port}`;

  return {
    url,
    clientId,
    clientSecret,
    serverEnv: {
      GITHUB_CLIENT_ID: clientId,
      GITHUB_CLIENT_SECRET: clientSecret,
      GITHUB_STAND_IN_URL: url,
      NODE_OPTIONS:
        `${process.env.NODE_OPTIONS ?? ""} --import ${preloadUrl}`.trim(),
    },
    signInAs: (account) => {
      signedInAccount = account;
    },
    authorize: async (authorizationUrl) => {
      const original = new URL(authorizationUrl);
      if (original.origin !== "https://github.com") {
        throw new Error(`Expected a github.com URL, got ${authorizationUrl}`);
      }
      const response = await fetch(
        new URL(`${original.pathname}${original.search}`, url),
        { redirect: "manual" },
      );
      const location = response.headers.get("location");
      if (response.status !== 302 || !location) {
        throw new Error(
          `GitHub stand-in refused the authorization: ${response.status} ${await response.text()}`,
        );
      }
      return location;
    },
    stop: async () => {
      server.closeAllConnections();
      server.close();
      await once(server, "close");
    },
  };
}
