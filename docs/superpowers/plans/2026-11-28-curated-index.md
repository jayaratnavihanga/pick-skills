# Curated Index Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the copied repo list with our own curated index: discover skill repos on GitHub, drop weak ones with hard gates, score the rest, and keep only the top 3 per job.

**Architecture:** Pure, tested functions in `scripts/curate.mjs`. A thin pipeline in `scripts/build-index.mjs` does the GitHub calls (through the `gh` CLI) and writes `skills/pick-skills/index.md` plus a star snapshot in `data/stars.json`. The weekly Action runs it.

**Tech Stack:** Node 22, ESM, `node:test`, `gh` CLI. No new dependencies.

**Spec:** the funnel agreed in chat on 2026-11-28 (stages 1-4): find, hard gates, score, cap per job. Stage 5 (head-to-head evals) is out of scope.

## Global Constraints

- No dependencies. Node built-ins and the `gh` CLI only.
- Hard gates (a repo failing any one is dropped): stars < 100; last push older than 180 days; archived; fork; no license, or `spdx_id` of `NOASSERTION`; no `SKILL.md` file anywhere in the tree; the first `SKILL.md` has no frontmatter with both `name:` and `description:`; name contains `awesome` (reading lists are not installs); an override repo now lives under a different owner.
- Cap: top 3 per job.
- Score: `log10(stars) + 2*log10(1 + growth30) + 1.5*mentions + log10(1 + commits90) - risk`, where risk = 1 for hooks, plus 0.5 for an MCP server.
- Discovery: topics `agent-skills`, `claude-skills`, `claude-code-skills`, each split into star bands `100..300`, `301..1000`, `>1000`, with `pushed:>=<today-180d>` and `fork:false` (every band is under GitHub's 1000-result search cap; checked 2026-11-28). Plus every GitHub repo linked from the source lists. Plus the override repos.
- Source lists (for discovery and the `mentions` count): `VoltAgent/awesome-agent-skills`, `hesreallyhim/awesome-claude-code`, `ComposioHQ/awesome-claude-skills`.
- Broch Builds data is no longer used. `data/repos.json` is deleted.
- Request budget: the Action's `GITHUB_TOKEN` allows about 1000 REST requests an hour. Tree and SKILL.md calls happen only for the top 6 per job by preliminary score.
- Rules for the implementer: no database migrations or remote pushes, no deploys, no `git push`, no PRs, no branch switches. Do not change a test's expected values to make it pass; stop and say why instead. Before finishing, run `node --test "skills/pick-skills/scripts/*.test.mjs" "hooks/*.test.mjs" "scripts/*.test.mjs"`.

## Review Focus

1. A repo matches several jobs. It is listed under each one, and each job is still capped at 3. Test in Task 1 (`topPerJob`).
2. First run with no `data/stars.json`. Growth is 0 and nothing throws. Test in Task 1 (`growth30`).
3. A `SKILL.md` with Windows line endings (`\r\n`) still counts as valid frontmatter. Test in Task 1 (`validFrontmatter`).
4. Links in source READMEs that point inside a repo (`/tree/main/skills/x`, `/blob/...`) or end in `.git` give the bare `owner/repo`, deduplicated case-insensitively. Test in Task 1 (`linkedRepos`).
5. A description with `|` or newlines does not break the markdown line. Test in Task 1 (`renderIndex`).

---

### Task 1: Pure curation functions

**Files:**
- Create: `scripts/curate.mjs`
- Test: `scripts/curate.test.mjs`

**Interfaces:**
- Produces (all exported from `scripts/curate.mjs`). A repo object `R` is `{ repo: 'owner/name', description: string|null, topics: string[], stars: number, pushedAt: ISO string, archived: bool, fork: bool, license: string|null /* spdx_id */, growth: number, mentions: number, commits90: number, hooks: bool, mcp: bool }`:
  - `JOBS: string[]`, the non-stack jobs in SKILL.md order: `clarify, plan, implement, debug, review, verify, coding-style, domain-model, architecture, security, security-audit, performance, ui-design, ui-art-direction, ui-polish, browser-tests, documents, diagrams, codebase-map, cost`.
  - `STACKS: string[]`: `nextjs, react, vue, svelte, angular, supabase, postgres, mongodb, redis, firebase, stripe, expo, react-native, flutter, swift, cloudflare, vercel, netlify, aws, azure, gcp, terraform, django, fastapi, rails, laravel, wordpress, shopify, dotnet`.
  - `metadataGate(r: R, now: Date): string|null`: the reason the repo is dropped, or null. Covers the stars, push age, archived, fork, license and `awesome` gates.
  - `validFrontmatter(text: string): boolean`.
  - `assignJobs(r: R): string[]`: matches the job regexes, plus `stack:<term>` for each stack term, against `(name + ' ' + description + ' ' + topics.join(' ')).toLowerCase()`, where name is the part after `/` with `-` and `_` turned into spaces.
  - `growth30(repo: string, stars: number, history: {date: string, stars: Record<string, number>}[], now: Date): number`: stars minus the stars in the newest snapshot that is at least 21 days old. 0 if there is none, or the repo is missing from it. Never negative.
  - `score(r: R): number`, using the Global Constraints formula.
  - `topPerJob(rows: (R & {jobs: string[], score: number})[], n: number): Map<string, R[]>`: each job's rows sorted by score, highest first, cut to `n`. Jobs come out in `JOBS` order, then stack jobs sorted alphabetically.
  - `linkedRepos(markdown: string): string[]`: unique `owner/repo` from `github.com/owner/repo` links. Strips `.git`. Case-insensitive dedupe that keeps the first spelling. Ignores owners `orgs`, `topics`, `sponsors`, `features`, `marketplace`, `apps`, `user-attachments`.
  - `renderIndex(byJob: Map<string, R[]>, date: string): string`.

Job regexes (word-ish matches on the lowercased text):

| Job | Regex |
|---|---|
| clarify | `/brainstorm\|clarif\|interview\|grill\|requirement\|\bprd\b/` |
| plan | `/\bplan(s\|ning)?\b\|roadmap\|task breakdown/` |
| implement | `/\btdd\b\|test-driven\|implementation/` |
| debug | `/debug\|root cause\|diagnos/` |
| review | `/review/` |
| verify | `/verif/` |
| coding-style | `/karpathy\|coding style\|coding guidelines\|clean code/` |
| domain-model | `/domain model\|\bddd\b/` |
| architecture | `/architect/` |
| security | `/secur\|harden\|owasp/` |
| security-audit | `/audit\|pentest\|vulnerab/` |
| performance | `/performance\|optimi[sz]/` |
| ui-design | `/\bui\b\|\bux\b\|design system\|frontend design/` |
| ui-art-direction | `/taste\|art direction\|aesthetic/` |
| ui-polish | `/polish\|animation\|motion/` |
| browser-tests | `/playwright\|puppeteer\|\be2e\b\|browser test/` |
| documents | `/\bdocx\b\|\bpdf\b\|\bxlsx\b\|\bpptx\b/` |
| diagrams | `/diagram\|mermaid\|excalidraw/` |
| codebase-map | `/codebase\|knowledge graph/` |
| cost | `/\btokens?\b\|\bcost\b/` |

Stack term `t` matches `\b<t>\b`, with these aliases: nextjs `/next\.?js/`, react-native `/react.native/`, dotnet `/\.net\b\|dotnet/`, gcp `/\bgcp\b\|google cloud/`, postgres `/postgres/`. Plain `react` must not match `react-native` text, so use `/\breact\b(?![- ]native)/`.

The format `renderIndex` writes, exactly:

```
# Skill index

Generated <date> by `scripts/build-index.mjs`: the top 3 repos per job, found on GitHub and scored by stars, star growth, mentions in curated lists, recent commits and risk. **Unvetted third-party code: read a repo before you install it.**

Install any skill repo with `npx skills add <owner>/<repo>` unless its README says otherwise.

## <job>

- `<owner/repo>`: <description, cleaned> (★<stars>, +<growth>/30d, <mentions> lists, last push <YYYY-MM-DD><, ⚠ hooks><, MCP>)
```

Cleaning: replace `|`, `\r` and `\n` with a space, squash whitespace, cut to 140 characters, and use `No description.` when it is empty.

- [ ] **Step 1: Write the failing tests** in `scripts/curate.test.mjs`, using `node:test` and `node:assert/strict`. Base fixture: `base = { repo: 'a/b', description: 'x', topics: [], stars: 500, pushedAt: '2026-11-01T00:00:00Z', archived: false, fork: false, license: 'MIT', growth: 0, mentions: 0, commits90: 0, hooks: false, mcp: false }`, with `now = new Date('2026-11-28')`.
  - `metadataGate`: `base` gives null. `{stars: 99}` gives a truthy result. `{pushedAt: '2026-05-01T00:00:00Z'}`, `{archived: true}`, `{fork: true}`, `{license: null}`, `{license: 'NOASSERTION'}` and `{repo: 'x/awesome-skills'}` all give truthy results.
  - `validFrontmatter`: `'---\nname: a\ndescription: b\n---\nbody'` gives true. The same text with `\r\n` gives true. `'---\nname: a\n---'` gives false. `'name: a\ndescription: b'` gives false.
  - `assignJobs`: `{repo: 'x/systematic-debugging'}` includes `debug`. `{description: 'Stripe payments for Next.js'}` includes `stack:stripe` and `stack:nextjs`. `{description: 'React Native skills'}` includes `stack:react-native` and not `stack:react`. `{repo: 'x/foo', description: 'cooking recipes'}` gives `[]`.
  - `growth30`: with history `[{date: '2026-10-30', stars: {'a/b': 400}}, {date: '2026-11-20', stars: {'a/b': 480}}]`, `growth30('a/b', 500, h, now)` equals 100, because the 2026-11-20 snapshot is less than 21 days old. Empty history gives 0. A star drop gives 0.
  - `score`: `score({...base, stars: 1000})` equals 3. Adding `hooks: true, mcp: true` lowers it by exactly 1.5. `mentions: 2` raises it by exactly 3.
  - `topPerJob`: 4 rows all with jobs `['debug']` and scores 1-4, plus one with `['debug', 'review']` and score 5. `debug` keeps 3 rows, scores `[5, 4, 3]`. `review` has 1 row. Key order is `['debug', 'review']`.
  - `linkedRepos`: `'[a](https://github.com/Foo/Bar) [b](https://github.com/foo/bar/tree/main/x) [c](https://github.com/x/y.git) [d](https://github.com/user-attachments/assets/z)'` gives `['Foo/Bar', 'x/y']`.
  - `renderIndex`: a row with description `'a|b\nc'` renders `'a b c'`. A row with `hooks: true` contains `', ⚠ hooks'`. Output has a `## debug` heading.

- [ ] **Step 2: Run** `node --test scripts/curate.test.mjs`. Expected: FAIL, because the module is not found.
- [ ] **Step 3: Implement** the exports above in `scripts/curate.mjs`.
- [ ] **Step 4: Run** `node --test scripts/curate.test.mjs`. Expected: all pass.
- [ ] **Step 5: Leave it uncommitted.** The main session reviews and commits.

### Task 2: Pipeline, data, workflow and docs

**Files:**
- Create: `scripts/build-index.mjs`, `data/sources.json`, `data/overrides.json`
- Delete: `scripts/build-index.js`, `data/repos.json`
- Modify: `.github/workflows/refresh-index.yml`, `.github/workflows/test.yml`, `README.md`, `skills/pick-skills/SKILL.md`
- Generated by running the pipeline: `skills/pick-skills/index.md`, `data/stars.json`

**Interfaces:**
- Consumes: every export of `scripts/curate.mjs` (Task 1).
- Produces: `node scripts/build-index.mjs` writes `skills/pick-skills/index.md` and `data/stars.json`, then prints one line: `index.md: <n> repos in <j> jobs from <c> candidates; dropped <d>`.

Data files:
- `data/sources.json`: `["VoltAgent/awesome-agent-skills", "hesreallyhim/awesome-claude-code", "ComposioHQ/awesome-claude-skills"]`
- `data/overrides.json`: `{ "add": {}, "exclude": [] }`. `add` maps `owner/repo` to a list of jobs, which replaces `assignJobs` for that repo. `exclude` lists repos that are always dropped.
- `data/stars.json`: `[{date, stars: {repo: n}}]`. Append today's snapshot of every gated candidate. Keep the newest 8 snapshots. If a snapshot for today already exists, replace it.

Pipeline order in `build-index.mjs` (one `gh(args): any` helper that calls `execFileSync('gh', ['api', ...args])` and parses the JSON):
1. Discover:
   - Run topic search for each topic/band pair: `search/repositories?q=topic:<t>+stars:<band>+pushed:>=<date>+fork:false&per_page=100&page=<p>`, until a page has fewer than 100 items or `page` reaches 10.
   - Fetch each source README (`repos/<s>/readme`, base64 `content`). Run `linkedRepos` on it, and count every repo it links as one mention of that source.
   - Add the `overrides.add` keys.
   - Repos that come from source links or overrides, and are not in the search results, are fetched one at a time with `repos/<r>`. Drop a repo when its `owner.login` (case-insensitive) differs from the requested owner, or when the fetch fails.
   - Map each result onto `R` (`license.spdx_id`, `pushed_at`, `stargazers_count`, `topics`).
2. Gate: apply `metadataGate` and `overrides.exclude`.
3. Assign jobs: `overrides.add[repo]`, or else `assignJobs`. Drop repos with no jobs.
4. Preliminary score: `score` with growth from `growth30`, mentions, `commits90 = 0` and no risk. Keep the top 6 per job (`topPerJob(rows, 6)`). Take the union of the repos kept.
5. For each repo in that union, call:
   - `repos/<r>/git/trees/HEAD?recursive=1`. Take hooks and MCP from `contentFlags`, imported from `skills/pick-skills/scripts/inspect-repos.mjs`. The first blob path matching `/(^|\/)SKILL\.md$/` is the skill file. If there is none, drop the repo.
   - `repos/<r>/contents/<path>`, then base64-decode it. If `validFrontmatter` fails, drop the repo.
   - `repos/<r>/commits?since=<now-90d>&per_page=100`. `commits90` is the array length, capped at 100.
6. Final score, then `topPerJob(rows, 3)`, then `renderIndex`. Write `index.md`, update `stars.json`, and print the summary line.

Docs and workflows:
- `refresh-index.yml`:
  - Run `node scripts/build-index.mjs`.
  - The change check becomes `git diff --quiet -I '^Generated ' -- skills/pick-skills/index.md`. When something changed, commit `skills/pick-skills/index.md data/stars.json` using `git add`.
  - When only `data/stars.json` changed, still commit it, so growth history builds up: `git add data/stars.json skills/pick-skills/index.md && git diff --cached --quiet -I '^Generated ' || git commit -m ...`.
- `test.yml`: add `"scripts/*.test.mjs"` to the test command. Do the same in the README "Tests" command.
- `SKILL.md`:
  - Sources item 3 becomes: "`index.md` in this skill's folder: the top 3 skill repos per job, found and scored weekly. Grep it for the job heading; don't read it whole."
  - Tie-break rule 4 becomes: "Earlier in `catalog.md` wins; in `index.md`, the higher line in the job's section wins."
  - Delete the "Picking well" bullet about `Directories` and `Guides`.
  - Step 4: "`index.md` repos only for jobs no catalog entry covers" stays as it is.
- `README.md`:
  - Replace the "index of 650+ skill repos in 15 categories" bullet with "an index of the top 3 GitHub skill repos per job, rebuilt weekly".
  - Rewrite "How the lists are kept up to date" to describe the funnel: the gates, the score formula and the cap, copied from Global Constraints.
  - Replace the Broch Builds/VoltAgent credit line with: "Discovery uses GitHub topics and the repos linked from VoltAgent/awesome-agent-skills, hesreallyhim/awesome-claude-code and ComposioHQ/awesome-claude-skills."
  - Mention `data/overrides.json`.

- [ ] **Step 1: Write** the data files and `scripts/build-index.mjs`. Delete the two old files.
- [ ] **Step 2: Update** both workflows, `SKILL.md` and `README.md` as listed.
- [ ] **Step 3: Run** `node scripts/build-index.mjs` (needs `gh auth status` to be signed in). Expected: the summary line, an `index.md` of 100-200 repo lines, and `data/stars.json` with 1 snapshot.
- [ ] **Step 4: Run** `node --test "skills/pick-skills/scripts/*.test.mjs" "hooks/*.test.mjs" "scripts/*.test.mjs"`. Expected: all pass.
- [ ] **Step 5: Run** `grep -rn "build-index.js\|repos.json\|Broch" --exclude-dir=.git --exclude-dir=docs .`. Expected: no output.
- [ ] **Step 6: Leave it uncommitted.** The main session reviews and commits.
