import { Suspense } from "react";
import { signOut } from "@/server/auth/actions";
import { requireSignedIn } from "@/server/auth/session";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
      <Suspense fallback={null}>
        <LearnerHome />
      </Suspense>
    </main>
  );
}

async function LearnerHome() {
  const { learner, application } = await requireSignedIn();
  const profile = await application.readProfile(learner, new Date());

  return (
    <>
      <h1 className="text-center font-heading font-semibold text-4xl tracking-tight">
        Em construção
      </h1>
      <p>Olá, {profile.name}!</p>
      <form action={signOut}>
        <button
          type="submit"
          className="rounded-md border px-4 py-2 font-medium"
        >
          Sair
        </button>
      </form>
    </>
  );
}
