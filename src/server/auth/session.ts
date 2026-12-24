import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { Application } from "@/server/application/application";
import type { Learner } from "@/server/application/learner";
import { isListed } from "@/server/auth/auth";
import { SIGN_IN_PATH } from "@/server/auth/paths";
import { getServices } from "@/server/services";

export type SignedIn = {
  learner: Learner;
  application: Application;
};

/**
 * The signed-in Learner and the application layer, or `null` for a visitor.
 * A session only counts while its GitHub account is still on the access list.
 * Once it is not, the Learner's sessions are deleted, so adding the account
 * back later does not revive them.
 *
 * Cached per request, so several components of one page can call it and still
 * read the session from the database only once.
 */
export const getSignedIn = cache(async (): Promise<SignedIn | null> => {
  const requestHeaders = await headers();
  const services = getServices();
  if (!services) return null;

  const session = await services.auth.api.getSession({
    headers: requestHeaders,
  });
  if (!session) return null;
  if (!isListed(services.accessList, session.user.githubId)) {
    const { internalAdapter } = await services.auth.$context;
    await internalAdapter.deleteUserSessions(session.user.id);
    return null;
  }

  return {
    learner: { id: session.user.id },
    application: services.application,
  };
});

/**
 * Guard for private pages and server actions: sends visitors to the sign-in
 * page and returns the Learner otherwise.
 */
export async function requireSignedIn(): Promise<SignedIn> {
  const signedIn = await getSignedIn();
  if (!signedIn) redirect(SIGN_IN_PATH);
  return signedIn;
}
