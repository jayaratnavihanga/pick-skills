---
name: pick-skills
description: Use when starting a new project, or the first feature in a repo whose CLAUDE.md has no "## Skills for this project" section, or when the user asks which agent skills, plugins or workflows to use for a project.
---

# Pick skills for a project

Pick one skill for each job this project needs, check the ones not yet installed, get the user's yes, then record the picks in CLAUDE.md so every later session uses them.

Sources, in this order:
1. Skills already installed (this session's available-skills list).
2. `index.md` in this skill's folder: the top 3 skill repos per job, found and scored weekly. Grep it for the job heading; don't read it whole.

Scripts live in `scripts/` in this skill's folder. Run them with `node <this skill's base directory>/scripts/<name>.mjs`. No shell available? Read the manifests yourself for the deps line, and write "not checked (no shell)" as the trust line of each missing pick.

## Jobs

`clarify` (shape an unclear request) · `plan` · `implement` (incl. test-first) · `debug` · `review` · `verify` (prove done) · `coding-style` · `domain-model` · `architecture` · `security` · `security-audit` · `performance` · `ui-design` · `ui-art-direction` · `ui-polish` · `browser-tests` · `documents` · `diagrams` · `codebase-map` · `cost` · `stack:<name>` (one per framework, database, auth, payments or hosting item in the profile).

## Steps

1. **Skip check.** Look for a `## Skills for this project` heading in `CLAUDE.md` or `AGENTS.md`. If it exists and the user did not ask to redo it, say so in one line and stop.

2. **Profile the project.** Read the README, any PRD/spec/docs, the manifest (`package.json`, `pyproject.toml`, `requirements.txt`, `go.mod`, `Cargo.toml`) and the top-level folders. Write one line: app type, stack, UI yes/no, database/auth yes/no, payments yes/no.
   If the folder has nothing to read, ask one question and stop until they answer: "What are you building, and with what stack?" Write no files first.

3. **List the jobs.** Any code project needs `clarify`, `plan`, `implement`, `debug`, `review`, `verify`, `coding-style`. Add a job only when the profile names a need for it: a `stack:` job per stack item, one `ui-design` job for a UI, `security` when there is auth, user data or payments, and so on. Add `ui-art-direction` or `ui-polish` only when the spec makes them separate work (a brand identity to create, a motion or polish pass), not just because the UI should look good.

4. **Score the candidates with the matrix.** Write this to a temp file and run `node <base>/scripts/pick.mjs <file>`:
   ```json
   { "jobs": ["clarify", "...", "stack:supabase"],
     "installed": [{ "name": "superpowers:systematic-debugging", "pack": "superpowers", "jobs": ["debug"], "repo": "obra/superpowers" }],
     "drop": [] }
   ```
   For each installed skill, set `jobs` from its description (the one judgment step), and `repo` when you know where it came from.
   Set `"locked": true` on an installed skill that the user's global instructions (`~/.claude/CLAUDE.md` or your agent's equivalent) or the project's `CLAUDE.md`/`AGENTS.md` tell sessions to use. Ignore the `## Skills for this project` section itself, so a redo can change old picks. Jobs a locked skill fills are not re-picked.
   The script applies the Scoring section below: one pick per job, or none when nothing clears the minimum bar. It prints the compact matrix for the proposal, the locked jobs, and the Use, Optional and "Don't use here" lists. Take them as they are.
   No shell? Apply the Scoring section by hand, using the numbers on each `index.md` line, in the job order the section gives.

5. **Search GitHub only for gaps.** If a `stack:` job has no candidate after step 4, run:
   `gh api "search/repositories?q=topic:agent-skills+<term>&sort=stars&order=desc&per_page=10" --jq '.items[] | "\(.full_name)  \(.stargazers_count)  \(.pushed_at[:10])  \(.description)"'`
   Without `gh`: `curl -s "https://api.github.com/search/repositories?q=topic:agent-skills+<term>&sort=stars&order=desc&per_page=10"`.
   `<term>` is a generic tech word (`supabase`, `fastapi`), never the project's name. Keep at most 3 relevant results pushed in the last 90 days. None relevant? Say so in one line and leave the block out.

6. **Inspect every missing pick.** One call for all of them, using the repo named in the index line:
   `node <base>/scripts/inspect-repos.mjs owner/repo owner/repo ...`
   Each output line is that pick's trust line. Drop a pick whose line says `NOT FOUND`, `ARCHIVED` or `(different owner)`, and say so in one line. Add it to `drop` and rerun `pick.mjs`, so the next candidate gets its chance. `⚠ hooks` means code that runs every session; `MCP` means a server process; say both plainly. `contents incomplete` or `contents unknown` means the check could not finish: say the repo was not fully checked, never that it is clean. `no hooks/scripts/MCP` covers only hooks.json, .mcp.json, plugin.json, .claude/settings.json and common script types.
   Check for the scanner with `skill-scanner --version`.

7. **Present, then wait.** Show the proposal in the shape below. Do not write, download or install anything before the user answers.
   If the user answers "scan first": for each missing pick, `git clone --depth 1 https://github.com/<owner/repo> <temp folder>`, then `skill-scanner scan-all <temp folder> --recursive --use-behavioral`. Add `--use-llm` only if the user has `SKILL_SCANNER_LLM_API_KEY` set, since that sends skill content to their model provider. Show findings at MEDIUM and above, delete the clones, and ask again.

8. **Write the section** after the yes. A plain "yes" approves the "Use" list; an "Optional" pick goes in only if the user names it. Add the CLAUDE.md section in the shape below (create CLAUDE.md if missing; replace the old section on a redo). Get the deps line from `node <base>/scripts/deps.mjs <project folder>`. Change nothing else in the file.

9. **Hand over installs.** List the install commands for the approved picks that are missing. The user runs them. Then tell them to start a new session: skills installed mid-session usually load only in the next one.

## Scoring

`scripts/pick.mjs` applies exactly this, and a test keeps the two in sync.

**Gate:** a candidate must do the job. That means it is under the job's heading in the index, or it is an installed skill whose `jobs` include it. Repos in `drop` are out.

Signal columns come from the index. An installed skill gets them only when its `repo` is in the index; otherwise it gets the neutral value in brackets.

| Group | Column | Points |
|---|---|---|
| **Popularity** | Stars | ≥50k **+3**; ≥10k **+2**; ≥1k **+1**; less, 0 (installed, unknown: +1) |
| **Growth** | Stars gained in 30 days | ≥10% of stars or ≥1,000 **+2**; ≥2% or ≥100 **+1**; less, 0 (unknown: 0) |
| **Credibility** | Curated-list mentions | +1 per list, max **+2** (unknown: 0) |
| | Official vendor (stack jobs) | **+3** |
| | Maintained: ≥10 commits in 90 days | **+1** (unknown: 0) |
| **Fit** | Dedicated to this job | **+2** (the description only mentions it: 0) |
| | Installed | **+3** (no install cost, already trusted) |
| | Same pack as an earlier pick | **+2** |
| | Fills another open job | **+1** |
| **Risk** (missing picks only) | Hooks | −1 |
| | MCP server | −1 |
| | Stale: no push in 90 days | −1 |

**Dedicated:**
- the job keyword is in the repo name or topics, or the repo is pinned to the job;
- for an installed skill, the keyword is in the skill's name, such as `systematic-debugging` for debug;
- stack jobs are always dedicated.

**Official vendor:** the repo owner is the stack's vendor (`supabase/…` for `stack:supabase`, `vercel-labs/…` for Next.js, `hashicorp/…` for Terraform and so on).

**MCP server:** only a server that runs a local command (`command` in `.mcp.json`). A hosted server (a `url` only) costs nothing.

**Minimum bar:** a missing candidate needs a total of at least **4**. Installed skills are exempt. If nothing clears the bar, leave the job empty. Don't fill it with a weak pick.

**Ties:** installed first, then the official vendor, then the higher index score, then the name in alphabetical order.

**Job order:**
1. `clarify`, `plan`, `implement`, `debug`, `review`, `verify`
2. The `stack:` jobs for data and payments (supabase, postgres, mongodb, redis, firebase, stripe)
3. `security`, `security-audit`
4. `ui-*`
5. `coding-style`
6. The other `stack:` jobs, in alphabetical order
7. Everything else

"Same pack" depends on this order.

**Locked jobs:** a job that a locked installed skill fills is left out of the matrix. Nothing in it goes on "Don't use here", and it doesn't count as an open job. The locked skill's pack still counts as an earlier pick for "Same pack".

**After scoring:**
- A pack counts as one pick, however many jobs it fills.
- Installed skills that lost a job go on the "Don't use here" line, unless they tied the winner's total or come from the winner's pack.
- The first 5 picks in job order go under "Use", installed or not. The rest go under "Optional".

## Shape of the proposal (step 7)

```
Profile: <the one line from step 2>

Set by your CLAUDE.md (not re-picked): <job (skill names); ...>

Use (at most 5, installed or not):
1. <skill names> — <jobs it fills> — <one-line reason tied to the profile> — installed | missing
...
Optional (add any by name):
1. <skill names> — <jobs> — <reason> — installed | missing

Why these picks:
<compact matrix from pick.mjs: Job | Pick (total) | Runner-up (total) | Deciding column>
<one line per job left empty: No strong skill for <job> (best: <name>, <total>)>

Missing picks, checked:
- <trust line from inspect-repos.mjs>
Install commands:
<command, copied from the repo's README>

Don't use here (overlap the picks above): <installed skill names (job); ...>

From GitHub search (unvetted, read the repo before installing):
- <owner/repo> — <stars>, last push <date> — <why>

<if skill-scanner is installed> Reply "yes", "scan first", or tell me what to change.
<if not> Reply "yes" or tell me what to change. To scan picks before installing: `uv tool install cisco-ai-skill-scanner`. A clean scan is not proof of safety.
```

Rules for the proposal:
- Installed pick: skill names exactly as the session lists them (`superpowers:brainstorming` for a plugin install, `brainstorming` for a plain skill).
- Missing pick: the repo as `owner/repo`.
- The cap on "Use" is a limit, not a target. Picks the user adds on top are fine.
- Install commands cover every missing pick, Use and Optional, and come from the repo's README (`gh api repos/<owner/repo>/readme --jq .content | base64 -d`), never from memory. No README command, or no shell? Write `npx skills add <owner/repo>` and say it is the generic command.
- Leave out any block with nothing in it.

## Shape of the CLAUDE.md section (step 8)

```markdown
## Skills for this project
Picked by pick-skills on <YYYY-MM-DD> for: <profile line>.

| When | Use |
|------|-----|
| <kind of task, e.g. New feature or unclear request> | <skill names> |
| ... | ... |

Don't use here (overlap the picks above): <installed skill names (job); ...>
<!-- pick-skills deps: <output of deps.mjs> -->
```

One row per kind of task. Only approved picks, named as in the proposal. Leave out the jobs set by the user's CLAUDE.md: those instructions already cover them. Leave out the "Don't use here" line when it is empty. No other rules, conventions or commands in this section.

## Picking well

- Fewer is better: a job, and so a pick, earns its place only if the profile names a need for it.
- Stack skills (Supabase, Next.js, Stripe, Expo, Cloudflare) only when the profile names that stack.
- Treat every repo as code you are about to run. Star counts and a clean scan lower the risk; they don't remove it.
