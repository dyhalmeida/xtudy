"use client";

import { FileUpIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type ChangeEvent,
  type ReactNode,
  useId,
  useState,
  useTransition,
} from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { formatCount } from "@/lib/format-count";

import { CourseMapPreview } from "../../_components/course-map-preview";
import {
  importCourseMapFile,
  previewCourseMapFile,
  startJourneyFromCourse,
  type TCourseMapRefusal,
  type TPreviewResponse,
} from "../actions";
import { COURSE_MAP_FIELD, MAX_COURSE_MAP_BYTES } from "../course-map-file";

type TImportState =
  | { status: "idle" }
  | { status: "failed" }
  | TCourseMapRefusal
  | {
      status: "imported";
      courseId: string;
      title: string;
      /** The Journey could not be created: the choice stays on screen. */
      journeyFailed?: boolean;
      /** The Learner asked for the Journey and the request is running. */
      creatingJourney?: boolean;
      /** The Journey exists but the Learner's first one stays active. */
      journeyKeptInactive?: boolean;
    }
  | (Extract<TPreviewResponse, { status: "ready" }> & { file: File });

/**
 * Two steps: choosing a file previews it, and confirming imports it. The
 * server validates the file again on confirmation.
 */
export function CourseMapImport() {
  const inputId = useId();
  const router = useRouter();
  const [fileName, setFileName] = useState<string | null>(null);
  const [state, setState] = useState<TImportState>({ status: "idle" });
  const [isPending, startTransition] = useTransition();

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    // Cleared so that choosing the same file again, once fixed, reads it anew.
    event.currentTarget.value = "";
    setFileName(file?.name ?? null);
    if (!file) {
      setState({ status: "idle" });
      return;
    }
    if (file.size > MAX_COURSE_MAP_BYTES) {
      setState({ status: "too_big" });
      return;
    }

    // A preview of another file must not stay on screen meanwhile.
    setState({ status: "idle" });
    startTransition(async () => {
      try {
        const result = await previewCourseMapFile(formDataOf(file));
        setState(result.status === "ready" ? { ...result, file } : result);
      } catch {
        setState({ status: "failed" });
      }
    });
  }

  function handleConfirm() {
    if (state.status !== "ready") return;
    const { file } = state;

    startTransition(async () => {
      try {
        const result = await importCourseMapFile(formDataOf(file));
        if (result.status === "imported") {
          setState({
            status: "imported",
            courseId: result.courseId,
            title: state.preview.title,
          });
          return;
        }
        setState(result);
      } catch {
        setState({ status: "failed" });
      }
    });
  }

  function handleStartJourney() {
    if (state.status !== "imported") return;
    const imported = state;
    setState({ ...imported, creatingJourney: true, journeyFailed: false });

    startTransition(async () => {
      try {
        const result = await startJourneyFromCourse(imported.courseId);
        if (result.status === "started" && result.active) {
          router.push("/");
          return;
        }
        if (result.status === "started") {
          setState({ ...imported, journeyKeptInactive: true });
          return;
        }
        setState({ ...imported, journeyFailed: true });
      } catch {
        setState({ ...imported, journeyFailed: true });
      }
    });
  }

  if (state.status === "imported" && state.journeyKeptInactive) {
    return (
      <section
        aria-labelledby="journey-created-title"
        className="flex flex-col gap-4 rounded-xl border bg-card p-5"
      >
        <div className="flex flex-col gap-1">
          <h2 id="journey-created-title" className="font-semibold text-xl">
            Jornada criada
          </h2>
          <p className="text-muted-foreground">
            A jornada de “{state.title}” foi criada, mas a sua jornada ativa
            continua a mesma. Você pode ativar a nova em “Jornadas”.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/"
            className={buttonVariants({ size: "lg", className: "h-11" })}
          >
            Ir para a jornada ativa
          </Link>
          <Link
            href="/jornadas"
            className="inline-flex h-11 items-center rounded-lg px-3 font-medium text-sm hover:bg-muted"
          >
            Ver as jornadas
          </Link>
          <Link
            href={`/catalogo/cursos/${state.courseId}`}
            className="inline-flex h-11 items-center rounded-lg px-3 font-medium text-sm hover:bg-muted"
          >
            Ver o curso
          </Link>
        </div>
      </section>
    );
  }

  if (state.status === "imported") {
    return (
      <section
        aria-labelledby="imported-title"
        className="flex flex-col gap-4 rounded-xl border bg-card p-5"
      >
        <div className="flex flex-col gap-1">
          <h2 id="imported-title" className="font-semibold text-xl">
            Curso importado
          </h2>
          <p className="text-muted-foreground">
            “{state.title}” está no seu catálogo. Quer criar uma jornada com ele
            agora? Uma fase por seção do curso, ou uma por módulo quando ele não
            tem seções.
          </p>
        </div>
        {state.journeyFailed ? (
          <p role="alert" className="text-destructive text-sm">
            Algo deu errado ao criar a jornada. O curso continua no seu
            catálogo: tente de novo em instantes.
          </p>
        ) : null}
        <div aria-live="polite" className="flex flex-wrap items-center gap-2">
          <Button
            size="lg"
            className="h-11"
            disabled={isPending}
            onClick={handleStartJourney}
          >
            {state.creatingJourney
              ? "Criando…"
              : "Criar jornada com este curso"}
          </Button>
          <Link
            href={`/catalogo/cursos/${state.courseId}`}
            aria-disabled={isPending}
            tabIndex={isPending ? -1 : undefined}
            onClick={(event) => {
              if (isPending) event.preventDefault();
            }}
            className="inline-flex h-11 items-center rounded-lg px-3 font-medium text-sm hover:bg-muted aria-disabled:pointer-events-none aria-disabled:opacity-50"
          >
            Só manter no catálogo
          </Link>
        </div>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <label
          htmlFor={inputId}
          className="flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-input border-dashed p-6 text-center outline-none transition-colors hover:bg-muted/40 has-focus-visible:outline-2 has-focus-visible:outline-ring"
        >
          <FileUpIcon
            aria-hidden="true"
            className="size-6 text-muted-foreground"
          />
          <span className="font-medium">
            {fileName ?? "Escolher o arquivo do mapa do curso"}
          </span>
          <span className="text-muted-foreground text-sm">
            Arquivo .json gerado pelo mapeamento do curso
          </span>
        </label>
        <input
          id={inputId}
          type="file"
          accept=".json,application/json"
          className="sr-only"
          disabled={isPending}
          onChange={handleFileChange}
        />
      </div>

      <div aria-live="polite" className="flex flex-col gap-4">
        {isPending ? (
          <p className="text-muted-foreground">
            {state.status === "ready" ? "Importando…" : "Lendo o arquivo…"}
          </p>
        ) : null}
        <ImportStateView state={state} />
      </div>

      {state.status === "ready" ? (
        <div className="flex flex-wrap gap-2">
          <Button
            size="lg"
            className="h-11"
            disabled={isPending}
            onClick={handleConfirm}
          >
            Confirmar importação
          </Button>
          <Link
            href="/catalogo"
            className="inline-flex h-11 items-center rounded-lg px-3 font-medium text-sm hover:bg-muted"
          >
            Cancelar
          </Link>
        </div>
      ) : null}
    </div>
  );
}

function formDataOf(file: File): FormData {
  const formData = new FormData();
  formData.append(COURSE_MAP_FIELD, file);
  return formData;
}

function ImportStateView({ state }: { state: TImportState }) {
  switch (state.status) {
    case "idle":
    case "imported":
      return null;
    case "ready":
      return <CourseMapPreview preview={state.preview} />;
    case "too_big":
      return (
        <Refusal title="O arquivo é grande demais">
          O limite é de 3 MB. Confira se você escolheu o arquivo do mapa do
          curso.
        </Refusal>
      );
    case "unreadable":
      return (
        <Refusal title="Não foi possível ler o arquivo">
          Ele não é um JSON válido. Escolha o arquivo .json gerado pelo
          mapeamento do curso.
        </Refusal>
      );
    case "failed":
      return (
        <Refusal title="Algo deu errado">
          Não foi possível concluir agora. Tente de novo em instantes.
        </Refusal>
      );
    case "already_in_catalog":
      return (
        <Refusal title="Este curso já está no seu catálogo">
          <span>
            Você já importou este curso como “{state.course.title}”. Atualizar
            um curso já importado ainda não é possível, então nada foi alterado.{" "}
          </span>
          <Link
            href={`/catalogo/cursos/${state.course.id}`}
            className="font-medium text-accent-foreground underline underline-offset-4"
          >
            Ver o curso
          </Link>
        </Refusal>
      );
    case "invalid":
      return (
        <Refusal
          title={`O mapa do curso tem ${formatCount(state.problemCount, "problema", "problemas")}`}
        >
          <span>Corrija o arquivo e escolha-o de novo. Nada foi salvo.</span>
          <ul className="mt-3 flex flex-col gap-2">
            {state.problems.map((item, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: static list, entries may repeat
              <li key={index} className="flex flex-col">
                <span className="font-medium text-foreground">
                  {item.where}
                </span>
                <span>{item.problem}</span>
              </li>
            ))}
          </ul>
          {state.problemCount > state.problems.length ? (
            <p className="mt-2">
              e mais{" "}
              {formatCount(
                state.problemCount - state.problems.length,
                "problema",
                "problemas",
              )}
              .
            </p>
          ) : null}
        </Refusal>
      );
  }
}

function Refusal({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-1 rounded-xl border border-destructive/40 bg-destructive/10 p-5"
    >
      <p className="font-semibold">{title}</p>
      <div className="text-muted-foreground text-sm">{children}</div>
    </div>
  );
}
