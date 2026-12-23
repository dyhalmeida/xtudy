import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import net from "node:net";
import path from "node:path";

const HOST = "127.0.0.1";
const START_TIMEOUT_MS = 20_000;
const STOP_TIMEOUT_MS = 5_000;
const REQUEST_TIMEOUT_MS = 5_000;
const POLL_INTERVAL_MS = 100;

const nextBin = path.resolve("node_modules/next/dist/bin/next");

export type TestServer = {
  baseUrl: string;
  port: number;
  /** Everything the server printed so far, for failure messages. */
  output: () => string;
  stop: () => Promise<void>;
};

type ServerEnv = Record<string, string | undefined>;

export type StartServerOptions = {
  /** Extra environment for the server. Receives the URL it will listen on. */
  env?: (baseUrl: string) => ServerEnv;
  /** Reuse a port, for example to restart a server the browser already knows. */
  port?: number;
};

// The server's configuration comes only from `options.env`, never from the
// shell that runs the tests nor from a developer's `.env.local`. Next.js
// loads `.env*` files only for variables that are not set yet, so every
// configuration variable is passed explicitly, empty when the test does not
// give it, and the app treats an empty value as missing.
const CONFIG_VARIABLES = [
  "DATABASE_URL",
  "BETTER_AUTH_SECRET",
  "BETTER_AUTH_URL",
  "GITHUB_CLIENT_ID",
  "GITHUB_CLIENT_SECRET",
  "ALLOWED_GITHUB_IDS",
];

function serverEnv(extra: ServerEnv): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env, ...extra };
  for (const name of CONFIG_VARIABLES) env[name] = extra[name] ?? "";
  // Vitest sets NODE_ENV to "test", which the child would inherit.
  return { ...env, NODE_ENV: "production" };
}

async function getAvailablePort(): Promise<number> {
  const server = net.createServer();
  server.listen(0, HOST);
  await once(server, "listening");

  const { port } = server.address() as net.AddressInfo;
  server.close();
  await once(server, "close");

  return port;
}

// The port opens before Next.js is ready, so wait for an HTTP response instead.
async function isReady(baseUrl: string): Promise<boolean> {
  try {
    const response = await fetch(baseUrl, {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    await response.body?.cancel();
    return true;
  } catch {
    return false;
  }
}

function hasExited(server: ChildProcess): boolean {
  return server.exitCode !== null || server.signalCode !== null;
}

async function stopServer(server: ChildProcess): Promise<void> {
  if (hasExited(server)) return;

  const exited = once(server, "exit");
  const forceKill = setTimeout(() => server.kill("SIGKILL"), STOP_TIMEOUT_MS);

  server.kill("SIGTERM");
  await exited;
  clearTimeout(forceKill);
}

/**
 * Starts the production build on a free port. Requires a previous `next build`.
 */
export async function startServer(
  options: StartServerOptions = {},
): Promise<TestServer> {
  const port = options.port ?? (await getAvailablePort());
  const baseUrl = `http://${HOST}:${port}`;
  const server = spawn(
    process.execPath,
    [nextBin, "start", "-p", String(port), "-H", HOST],
    {
      env: serverEnv(options.env?.(baseUrl) ?? {}),
      stdio: ["ignore", "pipe", "pipe"],
    },
  );

  let output = "";
  const collect = (chunk: Buffer) => {
    output += chunk.toString();
  };
  server.stdout.on("data", collect);
  server.stderr.on("data", collect);

  const deadline = Date.now() + START_TIMEOUT_MS;

  while (!(await isReady(baseUrl))) {
    if (hasExited(server)) {
      throw new Error(`Next.js server exited before it was ready:\n${output}`);
    }
    if (Date.now() >= deadline) {
      await stopServer(server);
      throw new Error(`Timed out waiting for the Next.js server:\n${output}`);
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }

  return {
    baseUrl,
    port,
    output: () => output,
    stop: () => stopServer(server),
  };
}
