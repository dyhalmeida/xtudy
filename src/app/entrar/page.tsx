import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Logo } from "@/components/logo/logo";
import { signInWithGitHub } from "@/server/auth/actions";
import { getServices } from "@/server/services";
import { SignInNotice } from "./_components/sign-in-notice";

export const metadata: Metadata = { title: "Entrar · Xtudy" };

export default function SignInPage({ searchParams }: PageProps<"/entrar">) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 p-6">
      {/* Decorative: the heading below already names the brand. */}
      <Logo variant="symbol" decorative className="size-14" />
      <h1 className="text-center font-heading font-semibold text-4xl tracking-tight">
        Xtudy agora e aumente seu XP<span className="text-primary">.</span>
      </h1>
      <Suspense fallback={null}>
        <SignInOptions searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function SignInOptions({
  searchParams,
}: Pick<PageProps<"/entrar">, "searchParams">) {
  await connection();

  if (!getServices()) {
    return (
      <p role="status" className="max-w-sm text-center">
        O login não está disponível neste ambiente.
      </p>
    );
  }

  const { error } = await searchParams;

  return (
    <>
      <SignInNotice error={typeof error === "string" ? error : undefined} />
      <form action={signInWithGitHub}>
        <button
          type="submit"
          className="rounded-md border px-4 py-2 font-medium outline-none transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
        >
          Entrar com GitHub
        </button>
      </form>
    </>
  );
}
