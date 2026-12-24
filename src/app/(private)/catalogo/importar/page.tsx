import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { requireSignedIn } from "@/server/auth/session";

import { CourseMapImport } from "./_components/course-map-import";

export const metadata: Metadata = { title: "Importar curso · Xtudy" };

export default function ImportCoursePage() {
  return (
    <>
      <header className="flex flex-col gap-3">
        <Link
          href="/catalogo"
          className="flex w-fit items-center gap-1.5 text-muted-foreground text-sm outline-none transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <ArrowLeftIcon aria-hidden="true" className="size-4" />
          Catálogo
        </Link>
        <h1 className="font-heading font-semibold text-3xl tracking-tight lg:text-4xl">
          Importar mapa do curso
        </h1>
        <p className="max-w-2xl text-muted-foreground">
          Escolha o arquivo e confira a pré-visualização. Se o curso já estiver
          no seu catálogo, ele é atualizado sem perder as aulas concluídas nem o
          XP. Nada é salvo até você confirmar.
        </p>
      </header>

      <Suspense fallback={null}>
        <SignedInImport />
      </Suspense>
    </>
  );
}

async function SignedInImport() {
  await requireSignedIn();
  return <CourseMapImport />;
}
