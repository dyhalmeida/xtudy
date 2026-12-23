"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { SIGN_IN_PATH } from "@/server/auth/session";
import { getServices } from "@/server/services";

export async function signInWithGitHub(): Promise<void> {
  const requestHeaders = await headers();
  const services = getServices();
  if (!services) redirect(SIGN_IN_PATH);

  const { url } = await services.auth.api.signInSocial({
    body: {
      provider: "github",
      callbackURL: "/",
      errorCallbackURL: SIGN_IN_PATH,
    },
    headers: requestHeaders,
  });
  redirect(url ?? SIGN_IN_PATH);
}

export async function signOut(): Promise<void> {
  const requestHeaders = await headers();
  const services = getServices();
  if (services) {
    await services.auth.api.signOut({ headers: requestHeaders });
  }
  redirect(SIGN_IN_PATH);
}
