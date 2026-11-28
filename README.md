# pick-skills

Stop spending the first hour of every project choosing agent skills.

`pick-skills` is a Claude Code skill. When you start a new project, it reads what you're building, picks the few skills that fit, asks you to confirm, and writes them into the project's `CLAUDE.md`. Every later session then knows which skill to use for which job.

## What it does

1. Reads your README, spec and manifest (`package.json`, `pyproject.toml`, …) and writes a one-line profile: app type, stack, UI, database, payments.
2. Matches that profile against:
   - the skills you already have installed,
   - a **curated catalog** of about 24 proven skill packs, with pick/skip rules and install commands copied from each repo's README,
   - an **index of 330+ skill repos** in 15 categories, with each repo's own GitHub description.
3. Searches GitHub's `agent-skills` topic only when your stack has no match yet.
4. Shows at most 5 core picks and 5 optional ones, each with a reason, and waits for your yes.
5. Writes a `## Skills for this project` section to `CLAUDE.md` and gives you the install commands for anything missing.

It never installs anything by itself, and it labels GitHub search results as unvetted.

## Install

Claude Code plugin:

```
/plugin marketplace add jayaratnavihanga/pick-skills
/plugin install pick-skills@pick-skills
```

Any agent that reads Agent Skills (Claude Code, Codex, Cursor, …):

```
npx skills add jayaratnavihanga/pick-skills
```

Manual: copy `skills/pick-skills/` into `~/.claude/skills/`.

## Use it

Start a new project and say what you want to build. The skill runs when the project's `CLAUDE.md` has no skills section yet. You can also run it any time with `/pick-skills`, or by asking "which skills should I use for this project?"

**Runs automatically with the plugin install.** The plugin ships a small `SessionStart` hook (`hooks/session-start.mjs`). When `CLAUDE.md` has no `## Skills for this project` section, it tells Claude to run pick-skills before brainstorming or any other workflow skill. When the section exists, the hook does nothing. To silence it for a project, add `<!-- pick-skills: off -->` to `CLAUDE.md`. The `npx skills add` and manual installs get the skill without the hook, so run `/pick-skills` yourself there.

## Example output

For a Next.js + Supabase + Stripe booking app:

```markdown
## Skills for this project
Picked by pick-skills on 2026-11-28 for: Next.js 16 web app with UI, Supabase auth + Postgres (RLS, realtime), Stripe deposits, Vercel.

| When | Use |
|------|-----|
| New feature or unclear request | superpowers:brainstorming, then superpowers:writing-plans |
| Writing code | karpathy-guidelines, ponytail |
| Database, RLS, auth | supabase |
| Payments | stripe |
| UI work | ui-ux-pro-max, design-taste-frontend |

Priority when several match: workflow first, then coding style, then stack, then UI.
```

## How the lists are kept up to date

- `skills/pick-skills/catalog.md` is hand-curated. Edit it when a better pack appears.
- `skills/pick-skills/index.md` is generated from `data/repos.json` with live GitHub data. It drops archived and deleted repos and flags repos with no push in over a year:

  ```
  node scripts/build-index.js
  ```

  It needs the GitHub CLI, signed in (`gh auth login`).

The repo list in `data/repos.json` is based on the [Broch Builds skills database](https://brochbuilds.com/skills).

## Safety

Skills are instructions your agent follows, so treat a skill repo like any other code you run. Read a repo before you install it, especially anything from the GitHub search step.

## License

MIT
