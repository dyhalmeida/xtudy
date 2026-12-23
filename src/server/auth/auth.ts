import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { ACCESS_RESTRICTED } from "@/server/auth/access-restricted";
import { SIGN_IN_PATH } from "@/server/auth/paths";
import type { ServerConfig } from "@/server/config";
import type { Database } from "@/server/db/client";
import * as schema from "@/server/db/schema";

const DAY_IN_SECONDS = 60 * 60 * 24;

/** Whether a GitHub user ID is on the access list. */
export function isListed(
  accessList: ReadonlySet<string>,
  githubId: unknown,
): boolean {
  const id = typeof githubId === "number" ? String(githubId) : githubId;
  return typeof id === "string" && accessList.has(id);
}

export function createAuth(config: ServerConfig["auth"], db: Database) {
  return betterAuth({
    appName: "Xtudy",
    baseURL: config.baseUrl,
    secret: config.secret,
    telemetry: { enabled: false },
    // Failures that happen before Better Auth knows the sign-in's own error
    // page, such as an expired state, also land on the sign-in page.
    onAPIError: { errorURL: new URL(SIGN_IN_PATH, config.baseUrl).toString() },
    database: drizzleAdapter(db, { provider: "pg", schema }),
    user: {
      modelName: "learner",
      additionalFields: {
        githubId: { type: "string", required: true },
        githubLogin: { type: "string", required: true },
      },
      // Runs before a Learner is created and on every later GitHub sign-in,
      // with the profile GitHub just returned. Refusing here means no Learner
      // and no session.
      validateUserInfo: ({ source }) => {
        const fromGitHub =
          source.method === "oauth" && source.oauth?.providerId === "github";

        if (
          fromGitHub &&
          isListed(config.accessList, source.oauth?.profile?.id)
        ) {
          return;
        }
        return {
          error: ACCESS_RESTRICTED,
          errorDescription: "This GitHub account is not on the access list",
        };
      },
    },
    session: {
      fields: { userId: "learnerId" },
      expiresIn: 30 * DAY_IN_SECONDS,
      updateAge: DAY_IN_SECONDS,
    },
    account: {
      fields: { userId: "learnerId" },
      // The app never calls GitHub on the Learner's behalf, so it keeps no
      // GitHub tokens: they are dropped below and never refreshed.
      updateAccountOnSignIn: false,
      accountLinking: { enabled: false },
    },
    databaseHooks: {
      account: {
        create: {
          before: async (account) => ({
            data: {
              ...account,
              accessToken: null,
              refreshToken: null,
              idToken: null,
              accessTokenExpiresAt: null,
              refreshTokenExpiresAt: null,
            },
          }),
        },
      },
    },
    socialProviders: {
      github: {
        clientId: config.github.clientId,
        clientSecret: config.github.clientSecret,
        mapProfileToUser: (profile) => ({
          githubId: String(profile.id),
          githubLogin: profile.login,
        }),
        // Keeps name, avatar and login in step with GitHub on each sign-in.
        overrideUserInfoOnSignIn: true,
      },
    },
    // Only GitHub sign-in, sign-out and the session read are used. Closing
    // the rest stops a Learner from editing fields such as their GitHub login.
    disabledPaths: [
      "/update-user",
      "/delete-user",
      "/change-email",
      "/link-social",
      "/unlink-account",
      "/list-accounts",
      "/account-info",
      "/get-access-token",
      "/refresh-token",
    ],
    plugins: [nextCookies()],
  });
}

export type Auth = ReturnType<typeof createAuth>;
