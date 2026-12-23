---
name: map-course
description: Map a Course from a course platform the Learner is signed in to into a Course Map file for Xtudy. Takes a course URL, reads the structure (sections, modules, lesson groups, lessons, durations and links) from the Learner's own logged-in Chrome, and writes a map that passes `pnpm course-map:check`. Maps the whole Course by default, or selected sections as a partial map. Use when asked to "map a course", "mapear um curso", "gerar o mapa do curso", "create a Course Map", or given a course URL to import into Xtudy.
---

# Map a Course

Turn a course URL into a Course Map: the structure of one Course, never its material (ADR 0001), read through the Learner's own browser (ADR 0004). The format lives in `src/lib/course-map/schema.ts`; the terms in `GLOSSARY.md`.

The flow is the same for every platform. What is specific to one platform lives in `platforms/<platform>.md`, next to the in-page scripts it uses:

| Platform | Hosts | Notes |
|---|---|---|
| Full Cycle | `plataforma.fullcycle.com.br` | [platforms/full-cycle.md](platforms/full-cycle.md) |

A host not listed here has no notes yet: follow [Mapping a new platform](#mapping-a-new-platform).

## Rules that never bend

These protect the Learner's account and the platform's paid content. Stop rather than break one.

1. **The session token never leaves the page.** Never call `get_network_request` on an authenticated request: it prints the `Authorization` header. Never print or return headers, cookies, `localStorage` or `sessionStorage`. Capture the token, if needed, inside a page closure (see the platform's session hook) and use it there.
2. **Only structural fields leave the page.** Every script you run in the page returns ids, titles, types, durations, counts, statuses and links built from ids. Never return e-mails or other personal data, playback or CDN links, lesson text, transcriptions, attachments or progress. The reading format is strict and refuses unknown fields.
3. **Large readings go to disk, not to the chat.** Collect the reading with `evaluate_script`'s `filePath`, so lesson titles never pass through the conversation and are never retyped by hand.
4. **Space requests out**, at least about 1 second apart, and read sequentially.
5. **Never open a lesson just to map it.** Opening one can change the Learner's "last access" or progress on the platform. Read the structure from lists and catalogs only. The one exception is the link spot check below, capped at 5 lessons.
6. **Never sign in for the Learner.** If the browser is not signed in, stop and ask them to sign in themselves.
7. **Course Maps stay out of Git.** Write them to `course-maps/` (git-ignored) and never commit or paste their content. Report totals and a few lesson titles at most.
8. **Never write a silently incomplete map.** An unknown lesson type, a lesson count that does not match the platform's, a link that cannot be built or a request that failed stops the build. Report what could not be read; never patch the reading by hand to make it pass.
9. **Leave the Learner's tabs alone.** Open your own tab and close it when done.

Before the first mapping of a platform, check that its terms of use allow it, or tell the Learner they have not been checked.

## Inputs

- **Course URL** (required): any page of the Course on its platform. Never navigate to a lesson URL; derive the Course's entry page from it, as the platform notes explain.
- **Sections** (optional): the sections to map. Leaving any section out produces a `partial` map. A Module is always mapped whole; there is no selection below sections.

## Flow

1. **Find the platform.** Match the URL's host against the table above and read the platform's notes in full. No notes: see [Mapping a new platform](#mapping-a-new-platform).
2. **Open your own tab.** `list_pages` on the `chrome-devtools-autoconnect` MCP, then `new_page` with `about:blank` and `background: true`. Note its `pageId`; ids change when the browser reconnects, so run `list_pages` again after a "Page ids have changed" note and find your tab by URL.
3. **Load the Course's entry page with the session hook**: `navigate_page` to the entry URL with the platform's hook file as `initScript`, when the notes provide one.
4. **Check the session** with the notes' check script. It returns booleans only. If the Learner is not signed in, close your tab and ask them to sign in; do not continue.
5. **Choose sections.** Whole Course by default. If the Learner wants a selection, list the sections with the notes' list script (ids, titles, status and counts only) and confirm the ids with them.
6. **Read the structure.** Run the platform's reader in the page. Readers start a job inside the page and return at once, because one long tool call can outlive the browser connection. Poll the job with the notes' status script until it is done, then collect the reading with `filePath` set to `course-maps/<course-slug>.reading.json` (absolute path in the repository).
7. **Build the map**:

   ```sh
   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON \
     .claude/skills/map-course/scripts/build-course-map.ts \
     course-maps/<course-slug>.reading.json \
     course-maps/<course-slug>.course-map.json \
     [--sections <id>,<id>]
   ```

   The builder checks the reading against the platform's own totals and the Course Map schema. On any problem it writes nothing, exits with code 1 and lists what it could not read: report that list to the Learner and stop. `--sections` filters a whole reading; with a reader that already read only the selected sections, the map is partial without it.
8. **Validate**: `pnpm course-map:check course-maps/<course-slug>.course-map.json`. Compare its totals with the totals the platform declares (the notes say where to find them).
9. **Spot-check links** (first mapping of a platform, or when the link format may have changed): follow [Checking lesson links](#checking-lesson-links).
10. **Clean up.** Close your tab with `close_page`. Delete the reading file; keep the map in `course-maps/`.
11. **Report** to the Learner: the map's path, completeness, sections, modules and lessons by type, video duration, sections the platform marks as under construction and what was done with them, warnings, and that the map is ready to import. No map content beyond a few lesson titles.

## Reading format

Every platform reader returns the same Course Reading, defined and checked in `scripts/course-reading.ts`:

```jsonc
{
  "readingVersion": 1,
  "platform": "full-cycle",
  "course": { "sourceId": "…", "title": "…", "url": "https://…" },
  "sections": [                       // or top-level "modules" when the platform has no sections
    {
      "sourceId": "…", "title": "…",
      "status": "under_construction",  // optional, the platform's own status
      "expectedModules": 3,            // optional, the platform's declared totals
      "expectedLessons": 117,
      "modules": [
        {
          "sourceId": "…", "title": "…", "expectedLessons": 27,
          "lessons": [
            {
              "sourceId": "…", "title": "…",
              "type": "video",          // video | text | link | quiz; anything else stops the build
              "rawType": "99",          // the platform's type, when "type" is "unknown"
              "duration": "12:34",      // seconds, mm:ss or h:mm:ss; kept only for videos
              "url": "https://…",       // on the Course's host
              "group": "…"              // becomes the Lesson Group label
            }
          ]
        }
      ]
    }
  ],
  "unreadSections": [{ "sourceId": "…", "title": "…" }],  // known but not read: makes the map partial
  "problems": ["…"]                   // what the reader could not read: any entry stops the build
}
```

Durations of texts, links and quizzes are dropped whatever the source says, and a video with a zero or empty duration gets none. A module the platform declares empty (`expectedLessons: 0`), and a section left with no modules, are left out with a warning: they have nothing to complete yet, and the schema needs at least one lesson per module. A Module listed in two sections stops the build, because the schema allows a Module in one section only.

## Checking lesson links

Opening a lesson has side effects on the platform (last access, progress, autoplay), so check at most 5 links per mapping, from different sections and modules, only when needed, and only with the lesson types the notes say are safe to open:

1. Pick lessons from different sections, modules and types in the new map (read them from the map file with a short `node -e` that prints only those lessons' ids, titles, groups and URLs).
2. Navigate your tab to each URL with the notes' playback blocker as `initScript`, so videos do not start.
3. Confirm the page opened that lesson with the notes' check (typically the platform's own request for that lesson id, seen in `list_network_requests` URLs, never in request details). Navigate the tab to `about:blank` right after.
4. Report each link as opened the right lesson or not. A wrong link means the notes' link format is wrong: fix the reader, and do not hand over the map.

## Mapping a new platform

No notes for the host: explore carefully, then write `platforms/<platform>.md` (and scripts beside it) so the next mapping follows the flow above.

1. **Terms of use.** Ask the Learner whether the platform's terms allow reading the structure of their own courses, or tell them they have not been checked.
2. **Find the Course's entry page**, the page that lists its sections or modules without opening a lesson.
3. **Prefer structured responses.** Load that page in your tab and list its requests with `list_network_requests` (URLs only). Catalog, module or curriculum endpoints returning JSON are the best source. Never call `get_network_request` on an authenticated request.
4. **Read responses inside the page.** Either intercept `XMLHttpRequest`/`fetch` with an `initScript` and keep only structural fields, or, if the API needs the session, capture the `Authorization` header inside a closure as `platforms/full-cycle/session-hook.js` does, and call the API from the page. Return field names and types first (a shape, not values) to learn the response, then only the allowlisted fields.
5. **Fall back to the screen** only when there is no structured source: read the entry page's DOM with `evaluate_script`, returning titles, ids and links. Expand collapsed lists by clicking, not by opening lessons.
6. **Map the hierarchy** onto the Course Map: Course, optional sections, Modules (always whole), Lesson Groups as labels, and Lessons typed `video`, `text`, `link` or `quiz`. Write down each platform type code you saw; any other stops the build.
7. **Find the declared totals** (lessons per module or section) so the builder can catch missing lessons, and the **lesson link format**, from links the page itself renders. Spot-check it as above.
8. **Write the reader** to return a Course Reading as a background job, with requests spaced out, and the notes: URL shape, endpoints, field mapping, type codes, fields to drop, totals, link format and how it was verified, side effects to avoid, and what is still unverified.
