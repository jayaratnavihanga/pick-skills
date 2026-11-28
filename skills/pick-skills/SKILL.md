---
name: pick-skills
description: Use when starting a new project, or the first feature in a repo whose CLAUDE.md has no "## Skills for this project" section, or when the user asks which agent skills, plugins or workflows to use for a project.
---

# Pick skills for a project

Pick the few skills that fit this project, get the user's yes, then record them in CLAUDE.md so every later session uses them.

The picks come from three places, in this order:
1. Skills already installed (this session's available-skills list).
2. `catalog.md` in this skill's folder: curated picks with pick/skip rules and checked install commands.
3. `index.md` in this skill's folder: 300+ more skill repos, by category. Search it with Grep for the project's stack and domain words; don't read it whole.

## Steps

1. **Skip check.** Look for a `## Skills for this project` heading in `CLAUDE.md` or `AGENTS.md`. If it exists and the user did not ask to redo it, say so in one line and stop.

2. **Profile the project.** Read the README, any PRD/spec/docs, the manifest (`package.json`, `pyproject.toml`, `Cargo.toml`, `go.mod`, …) and the top-level folders. Write one line: app type, stack, UI yes/no, database/auth yes/no, payments yes/no.
   If the folder has nothing to read, ask one question and stop until they answer: "What are you building, and with what stack?" Write no files first.

3. **Match.** For each need in the profile, take the best match: installed skill first, then `catalog.md` (obey its *Skip when*). Grep `index.md` only for needs the catalog doesn't cover. A project with no UI gets no design skills.
   More than 5 qualify for "Use"? Fill it in this order and move the rest to "Optional": workflow pack, stack the app can't work without (database, auth, payments), UI (if the profile has UI), coding style, everything else.

4. **Search GitHub only for gaps.** If a key stack item (framework, database, platform, payment provider) has no match in step 3, run:
   `gh api "search/repositories?q=topic:agent-skills+<term>&sort=stars&order=desc&per_page=10" --jq '.items[] | "\(.full_name)  \(.stargazers_count)  \(.pushed_at[:10])  \(.description)"'`
   Without `gh`: `curl -s "https://api.github.com/search/repositories?q=topic:agent-skills+<term>&sort=stars&order=desc&per_page=10"`.
   `<term>` is a generic tech word (`supabase`, `fastapi`), never the project's name. Keep at most 3 relevant results pushed in the last 90 days. None relevant? Say so in one line and leave the block out.

5. **Present, then wait.** Show the picks in the shape below and ask for a yes. Do not write or install anything before the user answers.

6. **Write the section** after the yes: add the CLAUDE.md section in the shape below (create CLAUDE.md if missing). Change nothing else in the file.

7. **Hand over installs.** List the install commands for the approved picks that are missing. The user runs them. Then tell them to start a new session: skills installed mid-session usually load only in the next one.

## Shape of the proposal (step 5)

```
Profile: <the one line from step 2>

Use (max 5):
1. <skill name> — <one-line reason tied to the profile> — installed | missing
...
Optional (max 5):
1. <skill name> — <reason> — installed | missing

Install commands for missing picks:
<command, copied from catalog.md or the repo's README>

From GitHub search (unvetted, read the repo before installing):
- <owner/repo> — <stars>, last push <date> — <why>

Write these to CLAUDE.md?
```

Rules for the proposal:
- Installed pick: skill names exactly as the session lists them (`superpowers:brainstorming` for a plugin install, `brainstorming` for a plain skill).
- Missing pick: the skill names in backticks on its catalog *Gives* line; if it has none, the repo as `owner/repo`.
- A skill pack (one repo or plugin) counts as one pick, however many skills it has.
- The caps limit what you propose; they are not targets. Picks the user adds on top are fine.
- Install commands cover every missing pick in the proposal, Use and Optional.
- An install command comes from `catalog.md` or the repo's README, never from memory. If you have neither, write `see <repo URL>` instead of a command.
- Every GitHub-search result is labeled unvetted.
- Leave out the GitHub-search block when step 4 did not run.

## Shape of the CLAUDE.md section (step 6)

```markdown
## Skills for this project
Picked by pick-skills on <YYYY-MM-DD> for: <profile line>.

| When | Use |
|------|-----|
| <kind of task, e.g. New feature or unclear request> | <skill names> |
| ... | ... |

Priority when several match: <e.g. workflow skills first, then coding style, then stack, then UI>.
```

One row per kind of task. Only approved picks, named as in the proposal. No other rules, conventions or commands in this section.

## Picking well

- Fewer is better: a pick earns its place only if the profile names a need for it.
- Prefer one skill pack per job. Don't stack three packs that all do planning.
- Always-useful picks for any code project (if installed or approved): one workflow pack and one coding-style skill.
- Stack skills (Supabase, Next.js, Stripe, Expo, Cloudflare) only when the profile names that stack.
- `Directories` and `Guides` in `index.md` are reading lists, not installs. Mention one only if the user asks for more to read.
