# Full Cycle

Notes for `plataforma.fullcycle.com.br`, learned in December 2026 on the product "Full Cycle 4.0".

**Terms of Use: not read.** Nobody has checked whether Full Cycle's Terms of Use allow reading the structure of a course this way. The owner was told. Say so to the Learner before mapping.

## URLs

- Catalog (the Course's entry page): `https://plataforma.fullcycle.com.br/courses/{product}/{classroom}/catalog/{category}`. `product` is a UUID, `classroom` (turma) and `category` are numbers.
- Learning path page: `…/catalog/{category}/list/{path}`.
- Course page: `…/catalog/{category}/list/{path}/module/{course}/conteudos`. **Opening it opens a lesson**, so never navigate there to map.
- Lesson: `…/catalog/{category}/list/{path}/module/{course}/conteudos?capitulo={course}&conteudo={content}`.

Given any of these, keep the part up to `catalog/{category}` and open that. Never open a course or lesson URL to map.

## Mapping

| Full Cycle | Course Map | `sourceId` |
|---|---|---|
| Product (category page) | Course, titled with the category name | product UUID |
| Learning path (trilha) | section | path id |
| Course (curso) | Module | course id |
| Chapter (capítulo) | Lesson Group label (`group`) | not kept |
| Content (conteúdo) | Lesson | content id |

The Course `url` is the catalog URL. Learning paths and courses keep the platform's order; lessons keep chapter order, then content order.

## API

Base `https://portal.fullcycle.com.br/api`, with the session's `Authorization: Bearer` header. `session-hook.js` captures it inside the page; `read-structure.js` makes these reads:

| Read | Path | Fields kept |
|---|---|---|
| Learning paths | `/learning_paths/categories/{category}/classrooms/{classroom}` | `name` (Course title); `learning_paths[]`: `id`, `name`, `status`, `total_courses`, `total_contents` |
| Courses of a path | `/learning_paths/{path}/classrooms/{classroom}` | `courses[]`: `id`, `name`, `total_contents` |
| Chapters and contents | `/cursos/turma/{classroom}/curso/{course}/capitulos.json?expand_contents=1` | `course` is gzip + base64 (`DecompressionStream("gzip")` in the page). Inside: `chapters[]`: `name`; `contents[]`: `id`, `title`, `duration`, `type` |

That is 1 + paths + courses reads: 47 for Full Cycle 4.0 (13 paths, 33 courses).

**Dropped, never returned from the page:** `custom_data` (the user's e-mail in base64), `url` and `video_url` (playback), `text`, `transcription`, `link`, `assessment`, `project_phase`, `supplementary_materials`, `access_status`, `progress`, `locked`, `current_content_id`, and everything else not listed above.

### Content types

| `type` | Seen as | Lesson type | `duration` |
|---|---|---|---|
| `12` | video | `video` | `mm:ss`, kept |
| `2` | text | `text` | `00:00`, dropped |
| `8` | external link | `link` | misleading (up to `180:00`), dropped |
| `6` | project challenge ("Desafio", carries `project_phase`) | `quiz` | misleading (`300:00`), dropped |

Any other `type` reaches the builder as `unknown` with its `rawType`, and the build stops. Add it here and to `TYPES` in `read-structure.js` once its meaning is known. Type `6` maps to `quiz` because a challenge is an activity done on the platform, not something watched or read; text, link and quiz all earn the same fixed XP.

### Totals

`total_courses` and `total_contents` of each learning path, and `total_contents` of each course, are what the platform declares. The reader passes them as `expectedModules` and `expectedLessons`, and the builder stops on any mismatch. In December 2026: 13 learning paths, 33 courses, 1,376 contents (1,319 videos, 33 texts, 22 links, 2 challenges).

### Learning paths under construction

Paths with `status: "under_construction"` (7 of 13 in December 2026) already list published courses and contents, and their totals match what can be read. They are mapped like the others, as they are today; the builder names them in its output. Re-import the Course as they grow.

A Module in two learning paths would break the schema (one section per Module). None was seen; the builder stops if it happens.

## Scripts

All run in your own tab, opened with `new_page` (`about:blank`, `background: true`).

1. **Open the catalog with the hook.** `navigate_page` to the catalog URL with the content of `full-cycle/session-hook.js` as `initScript`. The hook must be installed again after every full navigation.
2. **Check the session.** Returns booleans only:

   ```js
   async () => {
     for (let i = 0; i < 20 && !window.__xtudyHasSession; i++) {
       await new Promise((resolve) => setTimeout(resolve, 500));
     }
     return {
       catalogPage: /^\/courses\/[^/]+\/\d+\/catalog\/\d+/.test(location.pathname),
       session: window.__xtudyHasSession === true,
     };
   }
   ```

   `session: false` after the page loaded means the platform sent no authorized request: the Learner is probably signed out. Ask them to sign in.
3. **List sections** (only for a selection):

   ```js
   async () => {
     const [, , classroom, category] = /^\/courses\/([^/]+)\/(\d+)\/catalog\/(\d+)/.exec(location.pathname);
     const catalog = await window.__xtudyRead(`/learning_paths/categories/${category}/classrooms/${classroom}`);
     return catalog.learning_paths.map((path) => ({
       id: String(path.id), title: path.name, status: path.status,
       courses: path.total_courses, contents: path.total_contents,
     }));
   }
   ```

4. **Start the reader.** Pass the whole content of `full-cycle/read-structure.js` to `evaluate_script`, after setting `SECTION_IDS` for a selection. It returns `{ status: "started" }` and reads in the background, about 2 s per read (1.2 s pause plus the answer). It pauses on a worker's timer, because Chrome throttles the timers of a tab nobody is looking at. A whole Full Cycle 4.0 reading takes about 2 minutes.
5. **Poll** every 20 to 30 seconds until `done` or `error`. Keep every call short: the `chrome-devtools-autoconnect` connection drops now and then ("Target closed", then "Page ids have changed"), and the job keeps running in the page when it does. Run `list_pages` and find your tab by URL.

   ```js
   () => {
     const job = window.__xtudyReadingJob;
     return job
       ? { requests: job.requests, done: job.reading !== null, error: job.error,
           problems: job.reading ? job.reading.problems.length : null }
       : { job: false };
   }
   ```

   An `error` is the reason the job stopped (status and path only); report it.
6. **Collect** with `filePath` set to the absolute path of `course-maps/<course-slug>.reading.json`:

   ```js
   () => {
     const job = window.__xtudyReadingJob;
     if (!job || !job.reading) throw new Error("The reading is not finished");
     return job.reading;
   }
   ```

Then build and check the map as SKILL.md says.

## Lesson links and side effects

- The reader builds lesson links as `…/list/{path}/module/{course}/conteudos?capitulo={course}&conteudo={content}`. `capitulo` carries the **course** id, as in the links the platform opens by default, not the chapter id.
- Opening any lesson fires `POST /api/cursos/{course}/user-profile`, which can change the Learner's "last access". Lists of paths and courses do not.
- Opening a **text** lesson also fires `POST /api/content-progress/`, which may mark it as done. Video lessons did not, so check links with video lessons only.
- **Videos autoplay** in a cross-origin player iframe (`player.mediadelivery.net`). Blocking `HTMLMediaElement.play` in the page does not reach it. Navigate with the content of `full-cycle/block-playback.js` as `initScript`: it never gives the player iframe its address, so no video loads.
- The link opened the right lesson when the page requested `GET …/api/cursos/conteudo/{content}.json` for that content id and no other content, and the expanded chapter in the sidebar is the lesson's group. Read both in the page, returning booleans and paths only:

  ```js
  async () => {
    await new Promise((resolve) => setTimeout(resolve, 2500));
    const GROUP = "<the lesson's group>";
    const names = performance.getEntriesByType("resource").map((entry) => entry.name);
    const expanded = [...document.querySelectorAll(".MuiAccordion-root.Mui-expanded .MuiAccordionSummary-content")]
      .map((node) => node.textContent.trim());
    return {
      contentRequests: [...new Set(names.filter((name) => name.includes("/api/cursos/conteudo/")).map((name) => new URL(name).pathname))],
      expandedChapterMatches: expanded.some((text) => text.startsWith(GROUP)),
      videoRequests: names.filter((name) => /b-cdn\.net|mediadelivery/.test(name)).length,
    };
  }
  ```

  Then navigate the tab to `about:blank` at once.

## Verification log

| Date | What | Result |
|---|---|---|
| 2026-12-23 | Whole Full Cycle 4.0 reading (47 reads) and `pnpm course-map:check` | Valid, complete: 13 sections, 33 modules, 1,376 lessons (1,319 video, 33 text, 22 link, 2 quiz), 200h 55m 17s of video. Every path and course matched its `total_courses` / `total_contents`. |
| 2026-12-23 | Reading of 2 selected paths (Docker e Containers, SQL; 9 reads) | Valid, partial: 2 sections, 6 modules, 346 lessons (285 + 61, as declared). |
| 2026-12-23 | A first reading where one course answered `Failed to fetch` | The builder wrote nothing and listed the course and both mismatching totals. The reader now retries a failed read once. |
| 2026-12-23 | Lesson links, 5 lessons in 5 courses of 5 paths (Docker na prática, Comece por aqui, gRPC, TDD, RabbitMQ in an under-construction path) | All 5 loaded their own `cursos/conteudo/{content}.json` and expanded the lesson's chapter. Four were videos, one a text. Before the iframe blocker existed, the first video played for about 40 seconds and the gRPC one for a few; the text lesson posted `content-progress`. |
