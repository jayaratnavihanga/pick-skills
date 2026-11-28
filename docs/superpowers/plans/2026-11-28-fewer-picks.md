# Fewer Picks Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** pick-skills proposes at most 5 picks to use. It never re-picks or bans skills the user's CLAUDE.md already sets, and it picks the vendor's Supabase pack over a generic deploy helper.

**Architecture:** All selection rules live in `pickAll` in `skills/pick-skills/scripts/pick.mjs`. The MCP risk flag gets narrowed at index build time, in `scripts/curate.mjs` and `scripts/build-index.mjs`. The docs (`SKILL.md` and `README.md`) are updated by hand in the same change.

**Tech Stack:** Node ESM, `node:test`, no dependencies.

**Spec:** a review of a real run on a Next.js + Supabase app. It found 16 jobs and 14 skill names under "Use", and it led to 5 fixes:
1. Cap "Use" at 5 rows, installed picks included. A pack counts as one row, and the rest go to Optional.
2. Installed skills that the user's CLAUDE.md names are locked. Their jobs are not re-picked, and they never go on "Don't use here".
3. An installed skill that ties the winner's total, or comes from the winner's pack, never goes on "Don't use here".
4. On a tie, the official vendor wins. Only an MCP server that runs a local command costs −1; a hosted (URL-only) server costs nothing.
5. Step 3 of SKILL.md adds one `ui-design` job for a UI. `ui-art-direction` and `ui-polish` are added only when the spec makes them separate work. This is docs only.

## Global Constraints

- Test command: `node --test "skills/pick-skills/scripts/*.test.mjs" "hooks/*.test.mjs" "scripts/*.test.mjs"`
- `WEIGHTS` and `MIN_TOTAL` stay unchanged. The Scoring table labels in SKILL.md stay unchanged, because test 13 parses them.
- No new dependencies. Plain ESM, in the style of the existing files.

## Review Focus

1. A job matched by both a locked and a non-locked installed skill. The job is skipped, and the non-locked skill does not land on "Don't use here".
2. A locked skill with no `pack` or `repo`. Seeding the earlier packs must not crash.
3. Every job is locked. Then `picks`, `use` and `optional` are all empty, and the CLI still prints the locked line.
4. A `.mcp.json` that is invalid JSON, or that fails to fetch. It counts as local (`mcp: true`).
5. An installed winner tied with an installed loser from a different pack. Neither goes on "Don't use here".

---

### Task 1: Selection rules in pick.mjs (Codex)

**Files:**
- Modify: `skills/pick-skills/scripts/pick.mjs`
- Test: `skills/pick-skills/scripts/pick.test.mjs`

**Interfaces:**
- **Input:** `input.installed[]` gains an optional `locked: boolean`.
- **`pickAll(input, index, now)`** also returns `locked: { job: string, names: string[] }[]`.
  - It lists jobs in canonical job order.
  - `names` lists the locked skills that match the job, in input order.
- **`compareRows`** sorts by:
  1. total, high to low;
  2. installed first;
  3. official vendor (`points.official > 0`) first;
  4. raw `score`, high to low;
  5. name.
- **`decidingColumn`** returns `'Official vendor (tie-break)'` when the totals are equal, the installed status is equal, and only one row is official.

**Behaviour:**
- **Locked jobs:**
  - A job is locked when any installed skill with `locked: true` lists it in `jobs`.
  - Locked jobs are removed from the job list before scoring. So they get no row in `rows`, no entry in `picks`, and nothing on "Don't use here".
  - They also stop counting as open jobs for the "Fills another open job" point.
  - Each locked skill's `packKey` goes into `earlierPacks` before scoring starts. A later pick from the same pack still gets "Same pack".
- **Use and Optional:** the first 5 groups, in the order they are created (job order), go to `use`. All later groups go to `optional`, whether they are installed or missing.
- **"Don't use here":** an installed losing row is skipped when `row.total === winner.total`, or when `packKey(row) === packKey(winner)`.
- **CLI:** when `result.locked` is not empty, print one line after the "No strong skill" lines and before `Use:`:
  `\nSet by your CLAUDE.md (not re-picked): <job> (<names joined by ", ">); <job> (...)`

- [ ] **Step 1: Write the failing tests**

Change test 11. This is a spec change, so update its name and expected values exactly like this:

```js
test('11. Use takes the first five picks in job order, installed or not', () => {
  // same setup as today
  assert.deepEqual(result.use.map(({ name }) => name), [
    'x/clarify', 'x/plan', 'x/implement', 'x/debug', 'x/review',
  ]);
  assert.deepEqual(result.optional.map(({ name }) => name), ['x/verify', 'x/coding-style', 'docx']);
});
```

Add these tests:

```js
test('14. locked skills keep their jobs out of the matrix and seed Same pack', () => {
  const result = pick({ 'coding-style': [repo('x/style', { stars: 50_000, mentions: 2, dedicated: true })] }, {
    order: ['coding-style', 'debug', 'review'],
    installed: [
      { name: 'karpathy-guidelines', jobs: ['coding-style'], locked: true },
      { name: 'code-simplification', pack: 'addy', jobs: ['coding-style'] },
      { name: 'superpowers:systematic-debugging', pack: 'superpowers', jobs: ['debug'], locked: true },
      { name: 'superpowers:requesting-code-review', pack: 'superpowers', jobs: ['review'] },
    ],
  });
  assert.deepEqual(result.locked, [
    { job: 'debug', names: ['superpowers:systematic-debugging'] },
    { job: 'coding-style', names: ['karpathy-guidelines'] },
  ]);
  assert.deepEqual(result.picks.map(({ job }) => job), ['review']);
  assert.equal(result.picks[0].winner.points.samePack, 2);
  assert.deepEqual(result.dontUse, []);

  const allLocked = pick({}, { order: ['debug'], installed: [{ name: 'dbg', jobs: ['debug'], locked: true }] });
  assert.deepEqual([allLocked.picks, allLocked.use, allLocked.optional], [[], [], []]);
});

test('15. tie-break losers and same-pack losers stay off Don\'t use here', () => {
  const result = pick({ debug: [repo('x/big', { stars: 50_000 })] }, {
    order: ['implement', 'debug', 'coding-style'],
    installed: [
      { name: 'alpha-skill', pack: 'p', jobs: ['implement'] },
      { name: 'beta-skill', pack: 'p', jobs: ['implement'] },
      { name: 'omega', repo: 'x/big', jobs: ['debug'] },
      { name: 'other', jobs: ['debug'] },
      { name: 'gamma', jobs: ['coding-style'] },
      { name: 'delta', pack: 'q', jobs: ['coding-style'] },
    ],
  });
  assert.deepEqual(result.picks.map(({ winner }) => [winner.name, winner.total]), [
    ['alpha-skill', 4], ['omega', 6], ['delta', 4],
  ]);
  assert.deepEqual(result.dontUse, [{ name: 'other', jobs: ['debug'] }]);
  assert.match(formatMatrix(result), /implement \| alpha-skill \(4\) \| beta-skill \(4\) \| Name \(tie-break\)/);
});

test('16. on real index rows the Supabase vendor beats golive on the tie, and wins outright without the MCP point', () => {
  const golive = repo('mikehasa/golive-skill', { stars: 1621, commits90: 92, dedicated: true, score: 5.18 });
  const supabase = repo('supabase/agent-skills', { stars: 3150, commits90: 3, dedicated: true, mcp: true, score: 3.6 });
  const vercel = repo('vercel-labs/agent-skills', { stars: 35_066, mentions: 1, commits90: 9, dedicated: true, score: 7.04 });

  const tied = pick({ 'stack:supabase': [golive, supabase], 'stack:vercel': [vercel, golive] });
  assert.deepEqual(ranked(tied, 'stack:supabase'), [['supabase/agent-skills', 5], ['mikehasa/golive-skill', 5]]);
  assert.match(formatMatrix(tied), /stack:supabase \| supabase\/agent-skills \(5\) \| mikehasa\/golive-skill \(5\) \| Official vendor \(tie-break\)/);

  const hosted = pick({ 'stack:supabase': [golive, { ...supabase, mcp: false }], 'stack:vercel': [vercel, golive] });
  assert.deepEqual(ranked(hosted, 'stack:supabase'), [['supabase/agent-skills', 6], ['mikehasa/golive-skill', 5]]);
});
```

Add a CLI check to test 14 or test 5. Run `pick.mjs` on an input that has one locked skill, and assert that the output matches `/Set by your CLAUDE.md \(not re-picked\): debug \(dbg\)/`.

- [ ] **Step 2:** Run the test command. Tests 11, 14, 15 and 16 fail, and the others pass.
- [ ] **Step 3:** Implement the behaviour above in `pick.mjs`.
- [ ] **Step 4:** Run the test command. Everything passes.
- [ ] **Step 5:** Commit. The main session does this.

### Task 2: Penalize only a local MCP server (main session)

**Files:**
- Modify: `scripts/curate.mjs`, `scripts/build-index.mjs`
- Test: `scripts/curate.test.mjs`

**Interfaces:**
- `export function localMcp(text: string): boolean` in `curate.mjs`.
  - It returns true when any `mcpServers` entry has a string `command`.
  - It returns true when the JSON is invalid, so it stays conservative.
  - Otherwise it returns false.
- `inspectCandidate` in `build-index.mjs` fetches each `.mcp.json` blob only when `contentFlags` reports `mcp`. It then sets `mcp` to true when any file is missing, has no content, or `localMcp` returns true for it.

- [ ] **Step 1: Write the failing test**

```js
test('localMcp counts only servers that run a local command', () => {
  assert.equal(localMcp('{"mcpServers":{"supabase":{"type":"http","url":"https://mcp.supabase.com/mcp?features=docs"}}}'), false);
  assert.equal(localMcp('{"mcpServers":{"x":{"command":"npx","args":["-y","x"]}}}'), true);
  assert.equal(localMcp('{"mcpServers":{"a":{"url":"https://a"},"b":{"command":"node"}}}'), true);
  assert.equal(localMcp('{}'), false);
  assert.equal(localMcp('not json'), true);
});
```

- [ ] **Step 2:** Run the test and confirm it fails. Implement `localMcp` and the `inspectCandidate` change. Run the test and confirm it passes.
- [ ] **Step 3:** Commit.

### Task 3: Docs (main session)

- **SKILL.md:**
  - Step 3: add one `ui-design` job for a UI, and add `ui-art-direction` or `ui-polish` only when the spec makes them separate work.
  - Step 4: explain `locked`, and that it applies outside the `## Skills for this project` section.
  - Scoring: update Ties, After scoring, and the MCP note.
  - Proposal shape: add the "Set by your CLAUDE.md" line. "Optional" is no longer capped.
  - Step 8: leave locked jobs out of the table.
- **README.md:**
  - What it does: update step 6.
  - Matrix: update the Risk row and Ties.
  - Worked example: the score becomes 6, not 8.
  - Index score: update the risk sentence.
- **Verify:**
  - Run the test command.
  - Rerun `pick.mjs` on the CardKit input with locked skills.
  - Expect at most 5 rows under Use, `supabase/agent-skills` winning `stack:supabase`, and nothing from the user's CLAUDE.md on "Don't use here".
