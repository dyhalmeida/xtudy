# Keep Archived Lessons in place on re-import

Re-importing a Course matches its sections, Modules and Lessons by `sourceId` within the Course and updates them in place, so a Lesson that is renamed or moved keeps its row and its Lesson Completion. A Lesson that leaves the original platform is archived when it has a Lesson Completion, since `lesson_completion.lesson_id` refuses to lose it, and deleted otherwise. Only the Lesson stores that it is archived (`lesson.archived_at`).

A Module that leaves the source is deleted, which also takes it out of every Journey, unless Archived Lessons remain in it. Then it stays where it was, holding only them, and counts as archived: no column says so, it is read from its Lessons. A section follows the same rule with its Modules. Items that stay without being in the map keep their place after the item that preceded them, so importing the same map again plans no change and writes nothing.

A partial map leaves every Module it does not list as it is, except for the Lessons it moves into a Module it lists. A Module in a map is always whole, so a Lesson missing from a listed Module leaves it.

Journeys keep their Phases and order. New Modules are never added to a Journey by the re-import: the Learner is offered to add them to the Active Journey in a new Phase at its end.

## Considered Options

- **Mark Modules and sections archived in their own columns**: explicit, but the flag could disagree with the Lessons it describes, and #20 will add its own archiving of whole Courses.
- **Move Archived Lessons to one "archived" Module per Course**: simpler to read, but the Learner would lose where the Lesson used to be, and Journeys holding the old Module would lose its completed Lessons.

## Consequences

An Archived Lesson is always completed, keeps counting in Total XP and in progress, and stays visible in the Catalog and the Journey with the "Aula arquivada" mark, without a link to the platform. If it comes back to the source, it becomes active again with its completion. XP stays fixed at completion, so a new duration changes the Lesson but never a past completion.
