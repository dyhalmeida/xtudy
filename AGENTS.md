<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

\## Project structure

The application code lives in `/src/app/`, following the Next.js App Router conventions.

\## Stack

The exact versions and installed dependencies are in @package.json.

\## Commands

Script commands are in @package.json, under `scripts`.

\## Commits

Commits must follow the \[Conventional Commits\]([https://www.conventionalcommits.org](https://www.conventionalcommits.org)) standard.

\## Communication & GitHub Guidelines

**GitHub CLI:** Always use `gh` CLI for GitHub operations.

**User Questions:** Always communicate questions directed to the user in Brazilian Portuguese (pt-BR), whether asked in free text or through the AskUserQuestion tool.

**Branch Naming:** Always follow Conventional Commits naming conventions for branch names.

\## Open Pull Request

**Pull Requests:** Always open PRs as draft and assigned to me (`gh pr create --draft --assignee @me`).

**PR Titles:** Always follow \[Conventional Commits\]([https://www.conventionalcommits.org/](https://www.conventionalcommits.org/)) format.

**Language:** Always use English for all written content.

## Agent skills

### Issue tracker

Issues and specs are tracked in GitHub Issues (`dyhalmeida/xtudy`) via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root, created lazily. See `docs/agents/domain.md`.
