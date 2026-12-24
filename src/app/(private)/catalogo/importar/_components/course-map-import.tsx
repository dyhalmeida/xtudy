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

import { CourseChangesPreview } from "../../_components/course-changes-preview";
import { CourseMapPreview } from "../../_components/course-map-preview";
import {
  addNewModulesToJourney,
  importCourseMapFile,
  previewCourseMapFile,
  startJourneyFromCourse,
  type TCourseMapRefusal,
  type TImportResponse,
  type TPreviewResponse,
} from "../actions";
import { COURSE_MAP_FIELD, MAX_COURSE_MAP_BYTES } from "../course-map-file";

type TImportState =
  | { status: "idle" }
  | { status: "failed" }
  | { status: "preview_outdated" }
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
  | (Extract<TPreviewResponse, { status: "ready" }> & { file: File })
  | (Extract<TPreviewResponse, { status: "update_ready" }> & { file: File })
  | (Extract<TImportResponse, { status: "updated" }> & {
      /** Where the offer to add the new Modules to the Journey stands. */
      offer?: TNewModulesOffer;
    });

type TNewModulesOffer =
  "adding" | "added" | "no_active_journey" | "nothing_to_add" | "failed";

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
        setState(
          result.status === "ready" || result.status === "update_ready"
            ? { ...result, file }
            : result,
        );
      } catch {
        setState({ status: "failed" });
      }
    });
  }

  function handleConfirm() {
    if (state.status !== "ready" && state.status !== "update_ready") return;
    const { file } = state;
    const title =
      state.status === "ready" ? state.preview.title : state.update.title;

    startTransition(async () => {
      try {
        const result = await importCourseMapFile(
          formDataOf(file),
          state.status === "ready" ? "new_course" : "update",
          state.status === "ready" ? undefined : state.update.fingerprint,
        );
        if (result.status === "imported") {
          setState({ status: "imported", courseId: result.courseId, title });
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

  function handleAddNewModules() {
    if (state.status !== "updated") return;
    const updated = state;
    setState({ ...updated, offer: "adding" });

    startTransition(async () => {
      try {
        const result = await addNewModulesToJourney(
          updated.update.courseId,
          updated.newModules.map((module) => module.id),
        );
        setState({ ...updated, offer: result.status });
      } catch {
        setState({ ...updated, offer: "failed" });
      }
    });
  }

  if (state.status === "updated") {
    return (
      <div className="flex flex-col gap-6">
        <CourseChangesPreview
          update={state.update}
          eyebrow="Curso atualizado"
        />
        {state.newModules.length > 0 ? (
          <NewModulesOffer
            modules={state.newModules}
            courseId={state.update.courseId}
            offer={state.offer}
            isPending={isPending}
            onAdd={handleAddNewModules}
          />
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/catalogo/cursos/${state.update.courseId}`}
            className={buttonVariants({ size: "lg", className: "h-11" })}
          >
            Ver o curso
          </Link>
        </div>
      </div>
    );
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
            className="inline-flex h-11 items-center rounded-lg px-3 font-medium text-sm outline-none transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
          >
            Ver as jornadas
          </Link>
          <Link
            href={`/catalogo/cursos/${state.courseId}`}
            className="inline-flex h-11 items-center rounded-lg px-3 font-medium text-sm outline-none transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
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
            className="inline-flex h-11 items-center rounded-lg px-3 font-medium text-sm outline-none transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring aria-disabled:pointer-events-none aria-disabled:opacity-50"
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
            {state.status === "ready"
              ? "Importando…"
              : state.status === "update_ready"
                ? "Atualizando…"
                : "Lendo o arquivo…"}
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
            className="inline-flex h-11 items-center rounded-lg px-3 font-medium text-sm outline-none transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
          >
            Cancelar
          </Link>
        </div>
      ) : null}

      {state.status === "update_ready" ? (
        <div className="flex flex-wrap gap-2">
          {state.update.hasChanges ? (
            <Button
              size="lg"
              className="h-11"
              disabled={isPending}
              onClick={handleConfirm}
            >
              Confirmar atualização
            </Button>
          ) : null}
          <Link
            href={`/catalogo/cursos/${state.update.courseId}`}
            className={
              state.update.hasChanges
                ? "inline-flex h-11 items-center rounded-lg px-3 font-medium text-sm outline-none transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                : buttonVariants({ size: "lg", className: "h-11" })
            }
          >
            {state.update.hasChanges ? "Cancelar" : "Ver o curso"}
          </Link>
        </div>
      ) : null}
    </div>
  );
}

function NewModulesOffer({
  modules,
  courseId,
  offer,
  isPending,
  onAdd,
}: {
  modules: { id: string; title: string }[];
  courseId: string;
  offer: TNewModulesOffer | undefined;
  isPending: boolean;
  onAdd: () => void;
}) {
  return (
    <section
      aria-labelledby="new-modules-title"
      className="flex flex-col gap-3 rounded-xl border bg-card p-5"
    >
      <div className="flex flex-col gap-1">
        <h2 id="new-modules-title" className="font-semibold text-lg">
          {formatCount(modules.length, "módulo novo", "módulos novos")}
        </h2>
        <p className="text-muted-foreground text-sm">
          Eles não entraram em nenhuma jornada. Quer adicioná-los ao fim da sua
          jornada ativa, numa fase nova? As outras fases ficam como estão.
        </p>
      </div>
      <ul className="flex flex-col gap-1 text-sm">
        {modules.map((module) => (
          <li key={module.id}>
            <Link
              href={`/catalogo/cursos/${courseId}/modulos/${module.id}`}
              className="underline-offset-4 outline-none hover:underline focus-visible:outline-2 focus-visible:outline-ring"
            >
              {module.title}
            </Link>
          </li>
        ))}
      </ul>
      <div aria-live="polite" className="flex flex-col gap-2">
        {offer === "added" ? (
          <p className="font-medium text-sm">
            Adicionados numa fase nova da jornada ativa.{" "}
            <Link
              href="/"
              className="text-accent-foreground underline underline-offset-4 outline-none transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              Ver a jornada
            </Link>
          </p>
        ) : null}
        {offer === "no_active_journey" ? (
          <p className="text-muted-foreground text-sm">
            Você ainda não tem uma jornada ativa.
          </p>
        ) : null}
        {offer === "nothing_to_add" ? (
          <p className="text-muted-foreground text-sm">
            Eles já estão na sua jornada ativa.
          </p>
        ) : null}
        {offer === "failed" ? (
          <p role="alert" className="text-destructive text-sm">
            Algo deu errado ao adicionar os módulos. Tente de novo em instantes.
          </p>
        ) : null}
        {offer === "added" ||
        offer === "no_active_journey" ||
        offer === "nothing_to_add" ? null : (
          <Button
            size="lg"
            variant="outline"
            className="h-11 w-fit"
            disabled={isPending}
            onClick={onAdd}
          >
            {offer === "adding" ? "Adicionando…" : "Adicionar à jornada ativa"}
          </Button>
        )}
      </div>
    </section>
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
    case "updated":
      return null;
    case "ready":
      return <CourseMapPreview preview={state.preview} />;
    case "update_ready":
      return (
        <CourseChangesPreview
          update={state.update}
          eyebrow="Pré-visualização"
        />
      );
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
    case "preview_outdated":
      return (
        <Refusal title="O catálogo mudou desde a pré-visualização">
          Nada foi salvo. Escolha o arquivo de novo para ver o que muda agora.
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
