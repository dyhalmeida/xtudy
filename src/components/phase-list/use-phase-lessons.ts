"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { IJourneyModule } from "./journey.types";
import { moduleProgress } from "./lesson-progress";

export type TPhaseLessonsState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "failed" }
  | { status: "loaded"; modules: IJourneyModule[] };

export interface IPhaseLessons {
  state: TPhaseLessonsState;
  /** Loads the Lessons again after a failed load. */
  retry: () => void;
  /** Shows a Lesson as completed on `completedOn`, as the server recorded it. */
  markCompleted: (lessonId: string, completedOn: string) => void;
}

/**
 * The Lessons of a Phase that loads them on demand. They load the first time
 * the Phase opens and stay for the rest of the page view, so reopening it
 * loads nothing.
 *
 * `modules` is the Phase as the page knows it, with each Module's progress.
 * When the page refreshes with a progress the loaded Lessons do not match,
 * because a Lesson Completion happened elsewhere, the Lessons load again
 * while the old ones stay on screen.
 */
export function usePhaseLessons({
  url,
  isOpen,
  modules,
}: {
  url: string;
  isOpen: boolean;
  modules: IJourneyModule[];
}): IPhaseLessons {
  const [state, setState] = useState<TPhaseLessonsState>({ status: "idle" });
  const latestRequest = useRef(0);
  const progress = progressKey(modules);
  const requestedFor = useRef(progress);

  const load = useCallback(async () => {
    latestRequest.current += 1;
    const request = latestRequest.current;
    setState((current) =>
      current.status === "loaded" ? current : { status: "loading" },
    );
    const modules = await fetchModules(url);
    // An older request that answers late must not replace a newer answer.
    if (request !== latestRequest.current) return;
    setState((current) => {
      if (modules) return { status: "loaded", modules };
      // A refresh that fails keeps the Lessons already on screen.
      return current.status === "loaded" ? current : { status: "failed" };
    });
  }, [url]);

  useEffect(() => {
    if (!isOpen || state.status !== "idle") return;
    requestedFor.current = progress;
    void load();
  }, [isOpen, state.status, progress, load]);

  useEffect(() => {
    if (state.status !== "loaded" || requestedFor.current === progress) return;
    requestedFor.current = progress;
    if (progressKey(state.modules) === progress) return;
    void load();
  }, [state, progress, load]);

  const retry = useCallback(() => {
    requestedFor.current = progress;
    void load();
  }, [progress, load]);

  const markCompleted = useCallback((lessonId: string, completedOn: string) => {
    setState((current) =>
      current.status === "loaded"
        ? {
            status: "loaded",
            modules: current.modules.map((module) => ({
              ...module,
              lessons: module.lessons.map((lesson) =>
                lesson.id === lessonId ? { ...lesson, completedOn } : lesson,
              ),
            })),
          }
        : current,
    );
  }, []);

  return { state, retry, markCompleted };
}

/** The Modules with their Lessons, or null when they could not load. */
async function fetchModules(url: string): Promise<IJourneyModule[] | null> {
  try {
    const response = await fetch(url, {
      headers: { accept: "application/json" },
      cache: "no-store",
    });
    if (!response.ok) return null;
    const body: unknown = await response.json();
    return isModulesBody(body) ? body.modules : null;
  } catch {
    return null;
  }
}

/** The answer comes from this app's Route Handler: only its shape is checked. */
function isModulesBody(body: unknown): body is { modules: IJourneyModule[] } {
  return (
    typeof body === "object" &&
    body !== null &&
    "modules" in body &&
    Array.isArray(body.modules)
  );
}

/** Each Module's completed and total Lessons, to compare two views of a Phase. */
function progressKey(modules: IJourneyModule[]): string {
  return modules
    .map((module) => {
      const progress = moduleProgress(module);
      return `${module.id}:${progress.completedLessons}/${progress.totalLessons}`;
    })
    .join("|");
}
