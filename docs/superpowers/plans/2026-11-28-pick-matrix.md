# Skill-choosing matrix (pick.mjs)

## Context
pick-skills now has no hand-picked catalog. For each job it chooses between installed skills and the top 3 index repos, using loose tie-break rules that the agent applies by judgment, so two agents can pick differently for the same project. The user wants a fixed algorithm, a scoring matrix, so that:
- every agent picks the same skills for the same project;
- popularity, growth and credibility weigh heavily;
- weak matches don't get picked just because nothing better exists;
- the proposal shows the user *why* each skill won.

Decisions already made with the user:
- **The script scores and the agent shows the table.** A new `pick.mjs` scores every candidate. Without a shell, the agent applies the same table by hand.
- **Installed skills get a bonus (+3), not a guarantee.**
- **The biggest weight goes to signals:** popularity, growth and credibility.
- **Two additions:**
  - a **minimum bar**, so a job is left empty rather than given a weak pick;
  - **dedicated vs incidental fit**, so a repo built for the job beats one whose description merely mentions a word.

## The matrix

**Gate (before scoring):** a candidate must do the job. That means it is listed under the job's heading in `index.json`, or it is an installed skill whose `jobs` include the job. Candidates in the `drop` list are removed.

Signal columns come from `index.json`. An installed skill gets them only when its `repo` is in the index; otherwise it gets the neutral value in brackets.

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

**Dedicated** means one of these:
- the job's keyword matches the repo name or topics, not just the description;
- the repo is pinned to that job in `data/overrides.json`;
- for an installed skill, the job keyword is in the skill's name, for example `systematic-debugging` for debug.

Stack jobs are always dedicated, since they already match only on name and topics.

**Minimum bar:** a missing candidate must total **≥4** to be picked. Installed skills are exempt, since they're already in place. If no candidate clears the bar, the job stays empty, and the proposal says `No strong skill for <job> (best: <name>, <total>)`.

**Ties:** installed first, then the higher raw index `score`, then the alphabetical name.

**Weights:** signals can total up to 11 and fit up to 8. A popular, credible skill built for the job can beat a little-known installed one, but among equals the installed skill wins.

**Growth note:** growth stays 0 for every repo until `data/stars.json` holds a snapshot at least 21 days old, which will be around 2026-12-19.

**Job order** (it matters for "Same pack"): the script uses SKILL.md's canonical order, whatever order the input lists:
1. `clarify`, `plan`, `implement`, `debug`, `review`, `verify`
2. Data and payments stacks: `supabase`, `postgres`, `mongodb`, `redis`, `firebase`, `stripe`
3. `security`, `security-audit`
4. `ui-*`
5. `coding-style`
6. The other stacks, in alphabetical order
7. Every other job, in `JOBS` order

**Official vendor:** `owner === stack term`, plus an alias map:
- `nextjs`, `vercel`: `vercel-labs`
- `react`: `facebook`, `vercel-labs`
- `terraform`: `hashicorp`
- `azure`: `microsoft`
- `gcp`: `google`
- `aws`: `awslabs`, `aws`
- `react-native`: `expo`

Owner names are compared case-insensitively.

**Worked checks:**
- **`stack:supabase`:** an installed generic `db-helper` scores 3 (installed) + 1 (popularity unknown) = **4**. `supabase/agent-skills` (3,150★, 1 list, active, dedicated) scores 1 + 1 + 3 + 1 + 2 = **8**, so the vendor wins.
- **`debug`:** an installed `systematic-debugging` with no repo info scores 3 + 1 + 2 (dedicated) = **6**. A missing 1,246★ repo that matched "debug" only in its description, with 2 lists and hooks, scores 1 + 2 − 1 = **2**. That is below the bar, so it is never picked.
- **`debug` against a giant:** a missing `obra/superpowers` (328k★, 3 lists, active, hooks, pinned) scores 3 + 2 + 1 + 2 − 1 = **7**, which beats the installed one at 6. If the installed skill *is* from superpowers (`repo` given), it gets 6 + 2 + 3 = 11 (risk never applies to installed skills).
- **`performance` noise:** `Illyism/seo-skills` matched only in its description and lands below 4, so the job stays empty instead of being given an SEO skill.

## Changes

### 1. Move the job vocabulary into the skill folder
- Create `skills/pick-skills/scripts/jobs.mjs` holding `JOBS`, `STACKS` and the job and stack regexes, moved out of `scripts/curate.mjs`. Also add `jobsInText(text): string[]`, which runs the job regexes only.
- `scripts/curate.mjs` imports from it, and `assignJobs` keeps its behaviour. There is now one source, so nothing can drift, and the skill folder still stands alone under `npx skills add`.
- Add `dedicatedJobs(r)` to `curate.mjs`: `jobsInText(name + topics)` plus every stack job. Test it in `scripts/curate.test.mjs`: `x/systematic-debugging` gives `debug`, and a description-only "debug" gives nothing.

### 2. `scripts/build-index.mjs`: also write `skills/pick-skills/index.json`
- Write the same `byJob` data that feeds `renderIndex`, as `{ generated, jobs: { [job]: [{ repo, description, stars, growth, mentions, commits90, pushedAt, hooks, mcp, score, dedicated }] } }`, in rank order.
- `dedicated` is true when the job is in `dedicatedJobs(row)` or the repo is pinned to it in overrides.
- `.github/workflows/refresh-index.yml`: add `skills/pick-skills/index.json` to the `git add` and the diff check.

### 3. New `skills/pick-skills/scripts/pick.mjs`
It follows the pattern in `skills/pick-skills/scripts/inspect-repos.mjs`: ESM, pure exports, and the `pathToFileURL` CLI guard.

**Exports:**
- `WEIGHTS`, `MIN_TOTAL = 4`
- `jobOrder(jobs)`, `isOfficial(repo, job)`
- `pickAll(input, index, now)`
  - `input` is `{ jobs, installed: {name, pack, jobs, repo?}[], drop: [] }`.
  - It returns `{ rows: Map<job, Row[]>, picks: {job, winner|null, best}[], use, optional, dontUse }`.
  - Use and Optional follow today's rule: installed picks always go to Use, the first 5 missing picks in job order go to Use, and the rest go to Optional.
- `formatMatrix(result, { full })`
  - The compact default has one row per job: `Job | Pick (total) | Runner-up (total) | Deciding column`. A job with no pick shows `No strong skill (best: …)`.
  - `--full` prints every candidate row with all of its points.

**CLI:** `node pick.mjs <input.json> [--full]`. It reads `../index.json`.

### 4. New `skills/pick-skills/scripts/pick.test.mjs`
The existing CI glob runs it. It uses fixture indexes, with no network. Cases:
1. **Vendor wins:** on `stack:supabase`, 8 vs 4, and the installed skill lands in `dontUse`.
2. **Dedicated installed wins:** on `debug`, 6 vs 2, and the 2 is also below the bar.
3. **A giant beats an unknown installed skill:** 7 vs 6. With `repo` given, the installed skill scores 11 (6 signals + 2 dedicated + 3 installed) and wins.
4. **Signal buckets, at each threshold:**
   - Stars: 999 / 1k / 10k / 50k give 0 / 1 / 2 / 3.
   - Growth: 99 / 100 / 1,000, and 2% / 10% of stars, give 0 / 1 / 2 / 1 / 2.
   - Mentions: 3 cap at 2.
   - Commits: 9 / 10 give 0 / 1.
5. **Minimum bar:** a job whose only missing candidate totals 3 gives `winner: null`, with `best` set and nothing in `use`. An installed skill totalling 3 (its `repo` is in the index with 500★, no lists, under 10 commits, not dedicated: 3 installed + 0) is still picked.
6. **Dedicated:** with identical signals, the `dedicated: true` row beats the `dedicated: false` row by 2. An installed name containing the job keyword gets +2.
7. **Same pack:** with jobs `[clarify, debug]` and equal signals, the pack that won clarify wins debug through its +2.
8. **Risk:** with equal signals, the repo with hooks and MCP loses by 2.
9. **Drop:** a repo in `drop` never appears in `rows`.
10. **Ties:** installed first, then the raw score, then the name.
11. **Use/Optional:** with 7 missing picks, the first 5 in job order go to Use.
12. **Order:** the input's job order is ignored and canonical order is used.
13. **Drift guard:** the Scoring table in SKILL.md equals `WEIGHTS` and `MIN_TOTAL`.

### 5. `skills/pick-skills/SKILL.md`
- **Step 4:** write `{jobs, installed, drop: []}` to a temp file, run `node <base>/scripts/pick.mjs <file>`, and take its picks.
  - For each installed skill, the agent sets `jobs` from the skill's description, plus `repo` when it knows it. This is the one judgment step left.
  - Without a shell, the agent applies the Scoring table by hand, in the same job order.
- **New "Scoring" section:** the matrix, the dedicated rules, the minimum bar and the ties, copied exactly. The test in case 13 checks it.
- **Step 6:** if inspection drops a pick, add it to `drop` and rerun.
- **Step 7, the proposal:** add a `Why these picks:` block with the compact matrix and any `No strong skill` lines.
- **Remove** the old 4-rule tie-break list.

### 6. `README.md` and evals
- `README.md`: replace "How it chooses between skills that do the same job" with the matrix, the minimum bar and the worked checks.
- `evals/web-proposal/graders/has-why.md`: a new regex grader for `Why these picks`.

## Execution
Per CLAUDE.md:
- I wrote this plan. Codex builds parts 1–4 as one task, with tests first. I write parts 5–6 myself, since they are docs.
- After Codex finishes, I read the diff (source and tests), run the checks, and commit.
- The Codex brief carries the standard rules: no migrations, no `git push`, no PRs, no branch switches, no changing a test's expected values, and run the checks before finishing.

## Verification
1. `node --test "skills/pick-skills/scripts/*.test.mjs" "hooks/*.test.mjs" "scripts/*.test.mjs"` passes: the existing 33 tests plus the new ones.
2. Trigger the Action with `gh workflow run refresh-index.yml` and pull. `index.json` should list the same jobs and repos as `index.md`, with `dedicated` set.
3. Run the real-world check: `pick.mjs` on a Next.js + Supabase + Stripe input with `installed: []`.
   - Expect `vercel-labs/agent-skills`, `supabase/agent-skills` and `stripe/ai` to win.
   - Expect `performance` to come out as `No strong skill`.
   - Expect a compact matrix to print.
4. `claude plugin eval . --scaffold --allow-tools Write Edit`. The existing 8 cases plus `has-why` should pass, testing the by-hand path.
