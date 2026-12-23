import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Application } from "@/server/application/application";
import type { Learner } from "@/server/application/learner";
import { isListed } from "@/server/auth/auth";
import { getServices } from "@/server/services";

export const SIGN_IN_PATH = "/entrar";

export type SignedIn = {
  learner: Learner;
  application: Application;
};

/**
 * The signed-in Learner and the application layer, or `null` for a visitor.
 * A session only counts while its GitHub login is still on the access list,
 * so removing a login from the list closes that Learner's open sessions too.
 */
export async function getSignedIn(): Promise<SignedIn | null> {
  const requestHeaders = await headers();
  const services = getServices();
  if (!services) return null;

  const session = await services.auth.api.getSession({
    headers: requestHeaders,
  });
  if (!session) return null;
  if (!isListed(services.accessList, session.user.githubLogin)) return null;

  return {
    learner: { id: session.user.id },
    application: services.application,
  };
}

/**
 * Guard for private pages and server actions: sends visitors to the sign-in
 * page and returns the Learner otherwise.
 */
export async function requireSignedIn(): Promise<SignedIn> {
  const signedIn = await getSignedIn();
  if (!signedIn) redirect(SIGN_IN_PATH);
  return signedIn;
}
