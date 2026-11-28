# pick-skills

[![test](https://github.com/jayaratnavihanga/pick-skills/actions/workflows/test.yml/badge.svg)](https://github.com/jayaratnavihanga/pick-skills/actions/workflows/test.yml) [![refresh-index](https://github.com/jayaratnavihanga/pick-skills/actions/workflows/refresh-index.yml/badge.svg)](https://github.com/jayaratnavihanga/pick-skills/actions/workflows/refresh-index.yml)

Stop spending the first hour of every project choosing agent skills.

`pick-skills` is a Claude Code skill. When you start a new project, it reads what you're building, picks one skill for each job the project needs, checks the ones you don't have yet, asks you to confirm, and writes the picks into the project's `CLAUDE.md`. Every later session then knows which skill to use for which job, and which installed skills to leave alone.

## What it does

1. Reads your README, spec and manifest (`package.json`, `pyproject.toml`, `requirements.txt`, `go.mod`, `Cargo.toml`) and writes a one-line profile: app type, stack, UI, database, payments.
2. Lists the **jobs** the project needs (clarify, plan, implement, debug, review, verify, coding style, plus stack, UI, security and so on, only when the profile calls for them).
3. Fills **exactly one skill per job** from:
   - the skills you already have installed,
   - a **curated catalog** of about 24 proven skill packs, with the jobs each one fills, pick/skip rules and install commands copied from each repo's README,
   - an **index of the top 3 GitHub skill repos per job**, rebuilt weekly.
4. Searches GitHub's `agent-skills` topic only when a stack item has no match yet.
5. **Checks every pick you don't have yet**: stars, last push, license, renamed or archived repos, and whether it ships hooks, scripts or an MCP server. It can also scan them locally first.
6. Shows at most 5 core picks and 5 optional ones and waits for your yes.
7. Writes a `## Skills for this project` section to `CLAUDE.md` and gives you the install commands for anything missing.

It never installs anything by itself.

## How it chooses between skills that do the same job

Many skill packs overlap: three test-driven-development skills, four debugging skills, five review skills. pick-skills uses fixed rules, so the same project gets the same picks for everyone. The first rule that separates two candidates decides:

1. A skill from a pack already picked for an earlier job (one consistent workflow beats a mix).
2. Installed beats missing.
3. The curated catalog beats the index, which beats GitHub search.
4. Earlier in the catalog wins (catalog order is preference). In the index, the higher line in the job's section wins.

Installed skills that lose go on a **"Don't use here"** line in the section, so later sessions don't drift back to them.

## Install

Claude Code plugin (includes the auto-start hook):

```
/plugin marketplace add jayaratnavihanga/pick-skills
/plugin install pick-skills@pick-skills
```

Any agent that reads Agent Skills (Claude Code, Codex, Cursor, …), skill only:

```
npx skills add jayaratnavihanga/pick-skills
```

Manual: copy `skills/pick-skills/` into `~/.claude/skills/`.

## Use it

Start a new project and say what you want to build. You can also run it any time with `/pick-skills`, or by asking "which skills should I use for this project?"

**Runs automatically with the plugin install.** The plugin ships a small `SessionStart` hook (`hooks/session-start.mjs`):

- No `## Skills for this project` section yet: it tells Claude to run pick-skills before brainstorming or any other workflow skill.
- Section present: it compares the project's dependencies with the ones recorded at pick time. When you add one (say `stripe`), Claude offers a re-pick, but only if the new dependency is a major stack piece.
- `<!-- pick-skills: off -->` anywhere in `CLAUDE.md` silences it for that project.

The `npx skills add` and manual installs get the skill without the hook, so run `/pick-skills` yourself there.

## Example output

For a Next.js + Supabase + Stripe booking app, with the superpowers skills already installed:

```markdown
## Skills for this project
Picked by pick-skills on 2026-11-28 for: Next.js 16 web app with UI, Supabase auth + Postgres (RLS, realtime), Stripe deposits, Vercel.

| When | Use |
|------|-----|
| New feature or unclear request | superpowers:brainstorming, then superpowers:writing-plans |
| Writing code | superpowers:test-driven-development, karpathy-guidelines |
| Bugs and failing tests | superpowers:systematic-debugging |
| Database, RLS, auth | supabase |
| Payments | stripe |
| UI work | ui-ux-pro-max |
| Before saying done | superpowers:verification-before-completion |

Don't use here (overlap the picks above): tdd (implement); diagnosing-bugs (debug); grill-me, interview-me (clarify); ponytail (coding-style)
<!-- pick-skills deps: @supabase/supabase-js,next,react,stripe,tailwindcss,typescript -->
```

## Safety

A skill is instructions your agent follows. It can also ship scripts, and hooks that run code at every session start (this plugin has one). Treat a skill repo like any other code you run.

For each pick you don't have yet, pick-skills runs `scripts/inspect-repos.mjs`, which uses the public GitHub API, no account needed:

```
obra/superpowers  ·  328k★  ·  pushed 2026-11-28  ·  MIT  ·  ⚠ hooks, 16 scripts
some/repo  ·  renamed → other/name (different owner)  ·  4.8k★  ·  ...
```

- Picks that are deleted, archived, or renamed to a different owner (a common sign of a hijacked name) are dropped.
- `⚠ hooks` means code that runs every session. `MCP` means a server process. The proposal says both plainly.
- If [cisco-ai-defense/skill-scanner](https://github.com/cisco-ai-defense/skill-scanner) is installed (`uv tool install cisco-ai-skill-scanner`), you can answer "scan first". pick-skills clones each missing pick to a temp folder, runs `skill-scanner scan-all <dir> --recursive --use-behavioral`, shows the findings and deletes the clones. Nothing leaves your machine unless you have configured the scanner's AI judge.

A clean scan is not proof of safety. The scanner's own README says its rules alone catch only a small share of known-malicious skills, and that its AI judge is needed for real coverage.

## Tests

```
node --test "skills/pick-skills/scripts/*.test.mjs" "hooks/*.test.mjs" "scripts/*.test.mjs"
```

Behaviour tests for the skill itself live in `evals/` (8 cases: web app, CLI, empty folder, existing section, auto-trigger, overlapping skills, writing the section, new dependency). They run with Claude Code's built-in eval runner, which also runs a no-plugin baseline so you can see what the skill changes:

```
claude plugin eval . --scaffold --allow-tools Write Edit
```

`--scaffold` runs each case's `scaffold.sh`, which writes the fixture project. The cases grant no shell tool, because the runner refuses unsandboxed shells on Windows, so they test the no-shell path of the skill. The runner uses your Claude login (`claude auth login`).

## How the lists are kept up to date

- `skills/pick-skills/catalog.md` is hand-curated. Edit it when a better pack appears. Order within a job is preference.
- `skills/pick-skills/index.md` is generated from live GitHub data. Discovery uses GitHub topics and the repos linked from VoltAgent/awesome-agent-skills, hesreallyhim/awesome-claude-code and ComposioHQ/awesome-claude-skills.

The index drops forks, archived repos, repos with fewer than 100 stars or a last push more than 180 days ago, and repos with a missing or `NOASSERTION` license. It also drops names containing `awesome` and overrides that moved to a different owner. The first `SKILL.md` in the tree must have frontmatter with `name` and `description`.

The score is `log10(stars) + 2*log10(1 + growth30) + 1.5*mentions + log10(1 + commits90) - risk`. Each source list that links to a repo counts as one mention. Star growth uses the newest snapshot at least 21 days old, and recent commits cover the last 90 days. Risk subtracts 1 for hooks and 0.5 for an MCP server. The generator inspects the top 6 preliminary candidates per job and keeps up to 3 per job after final scoring. A repo can fill several jobs.

Use `data/overrides.json` to replace a repo's job assignments (`add`) or exclude it (`exclude`). A GitHub Action (`.github/workflows/refresh-index.yml`) runs the generator every Monday and commits changed results or star history. To run it locally, sign in to the GitHub CLI with `gh auth login`, then run:

```
node scripts/build-index.mjs
```

## License

MIT
