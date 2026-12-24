() => {
  // Full Cycle in-page reader. Pass this whole function to `evaluate_script`
  // on the catalog tab opened with session-hook.js. It starts the reading as
  // a job inside the page and returns at once, because one long tool call can
  // outlive the browser connection. Poll the job and collect the reading with
  // the short functions in full-cycle.md; collect it with `filePath`, so the
  // reading goes to disk and never through the chat.
  //
  // To read only some learning paths, list their ids here, e.g. ["1", "19"].
  const SECTION_IDS = null;

  const PAUSE_MS = 1200; // Space requests out: at least about 1 s apart.
  const TYPES = { 12: "video", 2: "text", 8: "link", 6: "quiz" };

  const match = /^\/courses\/([^/]+)\/(\d+)\/catalog\/(\d+)/.exec(
    location.pathname,
  );
  if (!match) {
    throw new Error(
      "Open the catalog URL first: /courses/{product}/{classroom}/catalog/{category}",
    );
  }
  if (typeof window.__xtudyRead !== "function" || !window.__xtudyHasSession) {
    throw new Error(
      "No session captured: reopen the catalog with session-hook.js",
    );
  }
  const running = window.__xtudyReadingJob;
  if (running && !running.reading && !running.error) {
    return { status: "already running", requests: running.requests };
  }
  const job = { requests: 0, reading: null, error: null };
  window.__xtudyReadingJob = job;

  const [, product, classroom, category] = match;
  const base = `${location.origin}/courses/${product}/${classroom}/catalog/${category}`;
  const clean = (value) => String(value ?? "").trim();
  // Declared totals are kept only when the platform gives a number.
  const total = (key, value) =>
    Number.isInteger(value) && value >= 0 ? { [key]: value } : {};
  // Chrome throttles timers in a tab the Learner is not looking at, so the
  // pauses run on a worker's timer when the page allows one.
  let ticker = null;
  try {
    ticker = new Worker(
      URL.createObjectURL(
        new Blob(
          ["onmessage = (event) => setTimeout(() => postMessage(0), event.data);"],
          { type: "text/javascript" },
        ),
      ),
    );
  } catch {
    ticker = null;
  }
  // A page that forbids blob workers fails them later, with an `error` event:
  // fall back to the page's own timer, and end the pause that was waiting.
  let wake = null;
  ticker?.addEventListener("error", () => {
    ticker = null;
    wake?.();
  });
  const pause = (ms) =>
    new Promise((resolve) => {
      if (!ticker) {
        setTimeout(resolve, ms);
        return;
      }
      const done = () => {
        ticker?.removeEventListener("message", done);
        wake = null;
        resolve();
      };
      wake = () => {
        wake = null;
        setTimeout(resolve, ms);
      };
      ticker.addEventListener("message", done);
      ticker.postMessage(ms);
    });
  // One retry after a longer pause, for a dropped connection or a busy
  // server. A second failure becomes a problem in the reading.
  const read = async (path) => {
    await pause(PAUSE_MS);
    job.requests += 1;
    try {
      return await window.__xtudyRead(path);
    } catch {
      await pause(PAUSE_MS * 5);
      job.requests += 1;
      return window.__xtudyRead(path);
    }
  };
  // The chapters answer carries `course` as gzip + base64.
  const unpack = async (packed) => {
    const bytes = Uint8Array.from(atob(packed), (char) => char.charCodeAt(0));
    const stream = new Blob([bytes])
      .stream()
      .pipeThrough(new DecompressionStream("gzip"));
    return JSON.parse(await new Response(stream).text());
  };

  const readAll = async () => {
    const problems = [];
    const catalog = await read(
      `/learning_paths/categories/${category}/classrooms/${classroom}`,
    );
    const paths = catalog.learning_paths ?? [];
    for (const id of SECTION_IDS ?? []) {
      if (!paths.some((path) => String(path.id) === String(id))) {
        problems.push(`Learning path ${id} is not in this catalog`);
      }
    }
    const wanted = SECTION_IDS
      ? paths.filter((path) =>
          SECTION_IDS.map(String).includes(String(path.id)),
        )
      : paths;

    const sections = [];
    for (const path of wanted) {
      const section = {
        sourceId: String(path.id),
        title: clean(path.name),
        status: clean(path.status),
        ...total("expectedModules", path.total_courses),
        ...total("expectedLessons", path.total_contents),
        modules: [],
      };
      sections.push(section);
      let detail;
      try {
        detail = await read(
          `/learning_paths/${path.id}/classrooms/${classroom}`,
        );
      } catch (error) {
        problems.push(
          `Learning path "${section.title}" (${path.id}): ${error.message}`,
        );
        continue;
      }
      for (const course of detail.courses ?? []) {
        try {
          const answer = await read(
            `/cursos/turma/${classroom}/curso/${course.id}/capitulos.json?expand_contents=1`,
          );
          const structure = await unpack(answer.course);
          const lessons = [];
          for (const chapter of structure.chapters ?? []) {
            for (const item of chapter.contents ?? []) {
              const type = TYPES[item.type];
              lessons.push({
                sourceId: String(item.id),
                title: clean(item.title),
                type: type ?? "unknown",
                ...(type ? {} : { rawType: String(item.type) }),
                ...(type === "video" ? { duration: clean(item.duration) } : {}),
                url: `${base}/list/${path.id}/module/${course.id}/conteudos?capitulo=${course.id}&conteudo=${item.id}`,
                group: clean(chapter.name),
              });
            }
          }
          section.modules.push({
            sourceId: String(course.id),
            title: clean(course.name),
            ...total("expectedLessons", course.total_contents),
            lessons,
          });
        } catch (error) {
          problems.push(
            `Course "${clean(course.name)}" (${course.id}): ${error.message}`,
          );
        }
      }
    }

    // Only structural fields leave the page: no token, e-mail, playback link,
    // lesson text, transcription or progress.
    return {
      readingVersion: 1,
      platform: "full-cycle",
      course: { sourceId: product, title: clean(catalog.name), url: base },
      sections,
      unreadSections: paths
        .filter((path) => !wanted.includes(path))
        .map((path) => ({
          sourceId: String(path.id),
          title: clean(path.name),
        })),
      problems,
    };
  };

  readAll()
    .then(
      (reading) => {
        job.reading = reading;
      },
      (error) => {
        job.error = error.message;
      },
    )
    .finally(() => ticker?.terminate());
  return { status: "started" };
}
