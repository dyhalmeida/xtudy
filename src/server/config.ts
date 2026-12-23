/**
 * Server configuration read from environment variables.
 *
 * Sign-in needs every variable below. When any of them is missing or invalid,
 * the app still builds and renders its public pages, but nobody can sign in
 * and every private page sends the visitor to the sign-in page. That is how
 * preview deployments run, and it keeps production closed if a variable is
 * dropped by mistake.
 */
export type ServerConfig = {
  databaseUrl: string;
  auth: {
    secret: string;
    baseUrl: string;
    github: { clientId: string; clientSecret: string };
    /** Numeric IDs of the GitHub accounts allowed to sign in. */
    accessList: ReadonlySet<string>;
  };
};

export type ConfigResult =
  { ok: true; config: ServerConfig } | { ok: false; problems: string[] };

const MIN_SECRET_LENGTH = 32;

type Env = Readonly<Record<string, string | undefined>>;

function value(env: Env, name: string): string | undefined {
  const raw = env[name]?.trim();
  return raw ? raw : undefined;
}

/** Splits `ALLOWED_GITHUB_IDS` on commas or whitespace. */
function parseAccessList(raw: string | undefined): string[] {
  return (raw ?? "").split(/[\s,]+/).filter(Boolean);
}

export function readServerConfig(env: Env = process.env): ConfigResult {
  const problems: string[] = [];
  const required = (name: string) => {
    const found = value(env, name);
    if (!found) problems.push(`${name} is not set`);
    return found ?? "";
  };

  const databaseUrl = required("DATABASE_URL");
  const secret = required("BETTER_AUTH_SECRET");
  const baseUrl = required("BETTER_AUTH_URL");
  const clientId = required("GITHUB_CLIENT_ID");
  const clientSecret = required("GITHUB_CLIENT_SECRET");
  const accessList = parseAccessList(env.ALLOWED_GITHUB_IDS);

  if (secret && secret.length < MIN_SECRET_LENGTH) {
    problems.push(
      `BETTER_AUTH_SECRET must have at least ${MIN_SECRET_LENGTH} characters`,
    );
  }
  if (baseUrl && !URL.canParse(baseUrl)) {
    problems.push("BETTER_AUTH_URL is not a valid URL");
  }
  // IDs, not logins: GitHub frees a login when its owner renames the
  // account, and someone else can then claim it.
  if (accessList.length === 0) {
    problems.push("ALLOWED_GITHUB_IDS lists no GitHub user ID");
  } else if (!accessList.every((id) => /^\d+$/.test(id))) {
    problems.push("ALLOWED_GITHUB_IDS must list numeric GitHub user IDs");
  }

  if (problems.length > 0) return { ok: false, problems };

  return {
    ok: true,
    config: {
      databaseUrl,
      auth: {
        secret,
        baseUrl,
        github: { clientId, clientSecret },
        accessList: new Set(accessList),
      },
    },
  };
}
