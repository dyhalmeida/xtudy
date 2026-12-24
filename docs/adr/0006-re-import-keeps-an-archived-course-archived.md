# Re-import keeps an archived Course archived

Importing a Course Map whose `sourceId` matches an archived Course updates the Course in place, like any re-import, and it stays archived. The preview says so and points to the restore button on the Course page. The Learner may archive a Course to be done with it, so a map should never bring it back into the Catalog or a Journey on its own.

Since the Course is out of the module picker, the Modules a re-import adds are not offered to the Active Journey. They are in the Course for when it is restored.

A Course is archived with `course.archived_at`, a column of its own: `lesson.archived_at` (ADR 0005) means a Lesson left the original platform, which is a different thing.

## Considered Options

- **Restore on re-import**: the Learner who imports the map again clearly wants the Course, but a re-import is also how a Learner keeps an old Course's completions in sync, and the preview would have to ask a question before it can show changes.
