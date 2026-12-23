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
import { Button } from "@/components/ui/button";
import { formatCount } from "@/lib/format-count";
import type { CourseMapImportResult } from "@/server/application/import-course-map";
import type { CourseMapPreviewResult } from "@/server/application/preview-course-map";

import { CourseMapPreview } from "../../_components/course-map-preview";
import { importCourseMapFile, previewCourseMapFile } from "../actions";
import { COURSE_MAP_FIELD, MAX_COURSE_MAP_BYTES } from "../course-map-file";

const LISTED_PROBLEMS = 50;

type TImportState =
  | { status: "idle" }
  | { status: "too_big" }
  | { status: "failed" }
  | Exclude<CourseMapPreviewResult, { status: "ready" }>
  | Exclude<CourseMapImportResult, { status: "imported" }>
  | (Extract<CourseMapPreviewResult, { status: "ready" }> & { file: File });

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
          router.push(`/catalogo/cursos/${result.courseId}`);
          return;
        }
        setState(result);
      } catch {
        setState({ status: "failed" });
      }
    });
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
          title={`O mapa do curso tem ${formatCount(state.problems.length, "problema", "problemas")}`}
        >
          <span>Corrija o arquivo e escolha-o de novo. Nada foi salvo.</span>
          <ul className="mt-3 flex flex-col gap-2">
            {state.problems.slice(0, LISTED_PROBLEMS).map((item, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: static list, entries may repeat
              <li key={index} className="flex flex-col">
                <span className="font-medium text-foreground">
                  {item.where}
                </span>
                <span>{item.problem}</span>
              </li>
            ))}
          </ul>
          {state.problems.length > LISTED_PROBLEMS ? (
            <p className="mt-2">
              e mais{" "}
              {formatCount(
                state.problems.length - LISTED_PROBLEMS,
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
