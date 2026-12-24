"use client";

import { ArchiveIcon, ArchiveRestoreIcon, Trash2Icon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { formatCount } from "@/lib/format-count";

export interface ICourseRemovalProps {
  course: {
    id: string;
    title: string;
    archived: boolean;
    /** Lessons completed in the Course: above zero it cannot be deleted. */
    completedLessons: number;
  };
  archiveAction: (formData: FormData) => void | Promise<void>;
  restoreAction: (formData: FormData) => void | Promise<void>;
  deleteAction: (formData: FormData) => void | Promise<void>;
}

/**
 * What the Learner can do to remove a Course from the Catalog: archive or
 * restore it, or delete it when nothing was studied. A Course with completed
 * Lessons explains why it cannot be deleted, and deleting asks first.
 */
export function CourseRemoval({
  course,
  archiveAction,
  restoreAction,
  deleteAction,
}: ICourseRemovalProps) {
  const canDelete = course.completedLessons === 0;

  return (
    <section
      aria-labelledby="course-removal-title"
      className="flex flex-col gap-4 rounded-xl border bg-card p-5"
    >
      <h2 id="course-removal-title" className="font-semibold">
        Arquivar ou excluir
      </h2>

      {course.archived ? (
        <form action={restoreAction} className="flex flex-col gap-2">
          <input type="hidden" name="courseId" value={course.id} />
          <p className="text-muted-foreground text-sm">
            Este curso está arquivado: não aparece na lista do catálogo nem
            entre os módulos que você pode adicionar a uma jornada. Suas aulas
            concluídas, seu XP e os módulos que já estão em jornadas continuam
            como estão.
          </p>
          <Button type="submit" size="lg" className="h-11 w-fit">
            <ArchiveRestoreIcon aria-hidden="true" />
            Restaurar curso
          </Button>
        </form>
      ) : (
        <form action={archiveAction} className="flex flex-col gap-2">
          <input type="hidden" name="courseId" value={course.id} />
          <p className="text-muted-foreground text-sm">
            Arquivar tira o curso da lista do catálogo e dos módulos que você
            pode adicionar a uma jornada. Aulas concluídas, XP e módulos que já
            estão em jornadas ficam como estão, e você pode restaurar o curso
            quando quiser.
          </p>
          <Button
            type="submit"
            variant="secondary"
            size="lg"
            className="h-11 w-fit"
          >
            <ArchiveIcon aria-hidden="true" />
            Arquivar curso
          </Button>
        </form>
      )}

      {canDelete ? (
        <DeleteCourseDialog course={course} deleteAction={deleteAction} />
      ) : (
        <p className="text-muted-foreground text-sm">
          <span className="font-medium text-foreground">
            Este curso não pode ser excluído.
          </span>{" "}
          Você já concluiu{" "}
          {formatCount(course.completedLessons, "aula", "aulas")} dele, e
          excluir o curso apagaria esse progresso e o XP ganho. Arquive o curso
          para tirá-lo do catálogo sem perder nada.
        </p>
      )}
    </section>
  );
}

interface IDeleteCourseDialogProps {
  course: ICourseRemovalProps["course"];
  deleteAction: ICourseRemovalProps["deleteAction"];
}

function DeleteCourseDialog({
  course,
  deleteAction,
}: IDeleteCourseDialogProps) {
  return (
    <Dialog>
      <DialogTrigger
        render={<Button variant="outline" size="lg" className="h-11 w-fit" />}
      >
        <Trash2Icon aria-hidden="true" />
        Excluir curso
      </DialogTrigger>
      <DialogContent className="dark">
        <form action={deleteAction} className="flex flex-col gap-4">
          <input type="hidden" name="courseId" value={course.id} />
          <DialogHeader>
            <DialogTitle>Excluir curso</DialogTitle>
            <DialogDescription>
              Excluir “{course.title}” apaga o curso e todas as aulas dele do
              seu catálogo e tira os módulos dele de todas as jornadas. Você
              ainda não concluiu nenhuma aula dele, então nenhum XP se perde.
              Essa ação não pode ser desfeita.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>
              Cancelar
            </DialogClose>
            <Button type="submit" variant="destructive">
              Excluir curso
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
