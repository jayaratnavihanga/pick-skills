import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { formatMatrix, isOfficial, jobOrder, MIN_TOTAL, pickAll, WEIGHTS } from './pick.mjs';

const now = new Date('2026-11-28T00:00:00Z');

function repo(name, fields = {}) {
  return {
    repo: name, description: '', stars: 500, growth: 0, mentions: 0, commits90: 0,
    pushedAt: '2026-11-01T00:00:00Z', hooks: false, mcp: false, score: 0, dedicated: false,
    ...fields,
  };
}

function pick(jobs, { installed = [], drop = [], order = Object.keys(jobs) } = {}) {
  const index = { generated: '2026-11-28', jobs };
  return pickAll({ jobs: order, installed, drop }, index, now);
}

function ranked(result, job) {
  return result.rows.get(job).map(({ name, total }) => [name, total]);
}

test('1. official Supabase vendor wins 8 to 4 against an installed generic helper', () => {
  const job = 'stack:supabase';
  const result = pick({
    [job]: [repo('supabase/agent-skills', { stars: 3150, mentions: 1, commits90: 10, dedicated: true })],
  }, { installed: [{ name: 'db-helper', pack: 'tools', jobs: [job] }] });

  assert.deepEqual(ranked(result, job), [['supabase/agent-skills', 8], ['db-helper', 4]]);
  assert.equal(result.picks[0].winner.name, 'supabase/agent-skills');
  assert.deepEqual(result.dontUse, [{ name: 'db-helper', jobs: [job] }]);

  for (const [term, owners] of Object.entries({
    supabase: ['supabase'], nextjs: ['vercel-labs'], vercel: ['vercel-labs'],
    react: ['facebook', 'vercel-labs'], terraform: ['hashicorp'], azure: ['microsoft'],
    gcp: ['google'], aws: ['awslabs', 'aws'], 'react-native': ['expo'],
  })) {
    for (const owner of owners) assert.equal(isOfficial(`${owner.toUpperCase()}/agent-skills`, `stack:${term}`), true);
  }
  assert.equal(isOfficial('google/skills', 'stack:azure'), false);
  assert.equal(isOfficial('supabase/agent-skills', 'debug'), false);
});

test('2. dedicated installed debugger wins 6 to 2 against an incidental missing repo', () => {
  const result = pick({ debug: [repo('x/tools', { stars: 1246, mentions: 2, hooks: true })] }, {
    installed: [{ name: 'systematic-debugging', pack: 'toolkit', jobs: ['debug'] }],
  });
  assert.deepEqual(ranked(result, 'debug'), [['systematic-debugging', 6], ['x/tools', 2]]);
  assert.equal(result.picks[0].winner.name, 'systematic-debugging');
  assert.ok(result.rows.get('debug')[1].total < MIN_TOTAL);
});

test('3. giant wins 7 to 6 until the installed skill inherits its full 6 signal points', () => {
  const jobs = {
    debug: [repo('obra/superpowers', { stars: 328_000, mentions: 3, commits90: 10, hooks: true, dedicated: true })],
  };
  const skill = { name: 'systematic-debugging', pack: 'superpowers', jobs: ['debug'] };

  const unknown = pick(jobs, { installed: [skill] });
  assert.deepEqual(ranked(unknown, 'debug'), [['obra/superpowers', 7], ['systematic-debugging', 6]]);
  assert.equal(unknown.picks[0].winner.name, 'obra/superpowers');

  const known = pick(jobs, { installed: [{ ...skill, repo: 'Obra/Superpowers' }] });
  assert.deepEqual(ranked(known, 'debug'), [['systematic-debugging', 11]]);
  const { points } = known.picks[0].winner;
  assert.deepEqual([points.stars, points.mentions, points.maintained, points.dedicated, points.installed], [3, 2, 1, 2, 3]);
});

test('4. signal buckets award the specified points at each threshold', () => {
  const points = (fields) => pick({ debug: [repo('x/tools', fields)] }).rows.get('debug')[0].points;
  assert.deepEqual([999, 1000, 10_000, 50_000].map((stars) => points({ stars }).stars), [0, 1, 2, 3]);
  assert.deepEqual([99, 100, 1000].map((growth) => points({ stars: 100_000, growth }).growth), [0, 1, 2]);
  assert.deepEqual([9, 10, 49, 50].map((growth) => points({ stars: 500, growth }).growth), [0, 1, 1, 2]);
  assert.equal(points({ mentions: 3 }).mentions, 2);
  assert.deepEqual([9, 10].map((commits90) => points({ commits90 }).maintained), [0, 1]);
});

test('5. a missing 3 stays below the bar while an installed 3 is picked', (t) => {
  const weak = pick({ performance: [repo('Illyism/seo-skills', { stars: 1000, mentions: 2 })] });
  const gap = weak.picks[0];
  assert.equal(gap.winner, null);
  assert.equal(gap.best.name, 'Illyism/seo-skills');
  assert.equal(gap.best.total, 3);
  assert.deepEqual(weak.use, []);
  assert.match(formatMatrix(weak), /No strong skill \(best: Illyism\/seo-skills, 3\)/);

  const known = pick({ performance: [repo('x/tools')] }, {
    installed: [{ name: 'toolkit', pack: 'tools', jobs: ['performance'], repo: 'x/tools' }],
  });
  assert.equal(known.picks[0].winner.name, 'toolkit');
  assert.equal(known.picks[0].winner.total, 3);
  assert.equal(known.use[0].name, 'toolkit');

  const fixture = mkdtempSync(join(tmpdir(), 'pick-skills-'));
  t.after(() => rmSync(fixture, { recursive: true }));
  const scripts = join(fixture, 'scripts');
  mkdirSync(scripts);
  for (const file of ['pick.mjs', 'jobs.mjs']) {
    copyFileSync(new URL(file, import.meta.url), join(scripts, file));
  }
  writeFileSync(join(fixture, 'index.json'), JSON.stringify({
    generated: '2026-11-28',
    jobs: { performance: [repo('Illyism/seo-skills', {
      stars: 1000, mentions: 2, pushedAt: new Date().toISOString(),
    })] },
  }));
  const input = join(fixture, 'input.json');
  writeFileSync(input, JSON.stringify({ jobs: ['performance'], installed: [], drop: [] }));
  const args = [join(scripts, 'pick.mjs'), input];
  const compact = execFileSync(process.execPath, args, { encoding: 'utf8' });
  assert.match(compact, /No strong skill for performance \(best: Illyism\/seo-skills, 3\)/);
  const full = execFileSync(process.execPath, [...args, '--full'], { encoding: 'utf8' });
  assert.match(full, /Job \| Candidate \| Stars \| Growth/);
  assert.match(full, /performance \| Illyism\/seo-skills \| 1 \| 0 \| 2(?: \| 0){9} \| 3/);
});

test('6. dedicated index rows and installed names get 2 points', () => {
  const result = pick({ debug: [
    repo('x/incidental', { stars: 10_000, mentions: 2 }),
    repo('x/dedicated', { stars: 10_000, mentions: 2, dedicated: true }),
  ] });
  assert.deepEqual(ranked(result, 'debug'), [['x/dedicated', 6], ['x/incidental', 4]]);
  assert.equal(result.picks[0].winner.name, 'x/dedicated');

  const named = pick({ debug: [] }, {
    installed: [{ name: 'toolkit:systematic-debugging', pack: 'toolkit', jobs: ['debug'] }],
  });
  assert.equal(named.picks[0].winner.points.dedicated, 2);
});

test('7. a pack that won clarify gets 2 more points on debug', () => {
  const shared = { stars: 10_000, mentions: 2 };
  const samePack = repo('x/toolkit', shared);
  const result = pick({
    clarify: [samePack],
    debug: [repo('a/debugger', { ...shared, score: 3 }), samePack],
  });
  assert.deepEqual(ranked(result, 'clarify'), [['x/toolkit', 5]]);
  assert.equal(result.picks[0].winner.points.otherJob, 1);
  assert.deepEqual(ranked(result, 'debug'), [['x/toolkit', 6], ['a/debugger', 4]]);
  assert.equal(result.picks[1].winner.points.samePack, 2);
  assert.match(formatMatrix(result), /debug \| x\/toolkit \(6\) \| a\/debugger \(4\) \| Same pack/);
  assert.match(formatMatrix(result, { full: true }), /a\/debugger/);
  assert.deepEqual(result.use.map(({ name, jobs }) => [name, jobs]), [['x/toolkit', ['clarify', 'debug']]]);

  const installed = pick({ clarify: [], debug: [] }, { installed: [
    { name: 'brainstorming', pack: 'toolkit', jobs: ['clarify'] },
    { name: 'systematic-debugging', pack: 'toolkit', jobs: ['debug'] },
  ] });
  assert.equal(installed.picks[1].winner.points.samePack, 2);
  assert.deepEqual(installed.use[0].names, ['brainstorming', 'systematic-debugging']);
  assert.equal(installed.use.length, 1);
});

test('8. hooks, MCP and staleness cost points only for missing repos', () => {
  const shared = { stars: 50_000, mentions: 2 };
  const oldDate = '2026-08-01T00:00:00Z';
  const risky = repo('x/with-hooks', { ...shared, hooks: true, mcp: true });
  const allRisk = { ...risky, pushedAt: oldDate };
  const missing = pick({ debug: [repo('x/clean', shared), risky] });
  assert.deepEqual(ranked(missing, 'debug'), [['x/clean', 5], ['x/with-hooks', 3]]);
  const stale = pick({ debug: [allRisk] });
  assert.equal(stale.picks[0].best.points.stale, -1);
  assert.equal(stale.picks[0].best.total, 2);

  const installed = pick({ debug: [allRisk] }, {
    installed: [{ name: 'toolkit', pack: 'tools', jobs: ['debug'], repo: 'x/with-hooks' }],
  });
  const { points, total } = installed.picks[0].winner;
  assert.deepEqual([points.hooks, points.mcp, points.stale, total], [0, 0, 0, 8]);
});

test('9. dropped repos do not enter the matrix', () => {
  const result = pick({ debug: [repo('x/drop'), repo('x/keep')] }, {
    drop: ['X/Drop'],
    installed: [{ name: 'systematic-debugging', pack: 'tools', jobs: ['debug'], repo: 'x/drop' }],
  });
  assert.deepEqual(ranked(result, 'debug'), [['x/keep', 0]]);
});

test('10. total ties break by installed status, raw index score, then name', () => {
  const shared = { stars: 10_000, mentions: 2 };
  const result = pick({ debug: [
    repo('x/zulu', { ...shared, score: 3 }),
    repo('x/first-by-name-only', { ...shared, score: 1 }),
    repo('x/alpha', { ...shared, score: 3 }),
  ] }, { installed: [{ name: 'zzz', pack: 'tools', jobs: ['debug'] }] });
  assert.deepEqual(ranked(result, 'debug'), [
    ['zzz', 4], ['x/alpha', 4], ['x/zulu', 4], ['x/first-by-name-only', 4],
  ]);
});

test('11. Use takes the first five picks in job order, installed or not', () => {
  const jobs = Object.fromEntries(['coding-style', 'verify', 'review', 'debug', 'implement', 'plan', 'clarify']
    .map((job) => [job, [repo(`x/${job}`, { stars: 10_000, mentions: 2 })]]));
  const result = pick({ ...jobs, documents: [] }, {
    installed: [{ name: 'docx', pack: 'office', jobs: ['documents'] }],
  });

  assert.deepEqual(result.use.map(({ name }) => name), [
    'x/clarify', 'x/plan', 'x/implement', 'x/debug', 'x/review',
  ]);
  assert.deepEqual(result.optional.map(({ name }) => name), ['x/verify', 'x/coding-style', 'docx']);
});

test('12. requests use canonical job order regardless of input order', () => {
  const canonical = [
    'clarify', 'plan', 'implement', 'debug', 'review', 'verify',
    'stack:supabase', 'stack:postgres', 'stack:mongodb', 'stack:redis', 'stack:firebase', 'stack:stripe',
    'security', 'security-audit', 'ui-design', 'ui-art-direction', 'ui-polish', 'coding-style',
    'stack:aws', 'stack:nextjs', 'stack:react', 'domain-model', 'architecture', 'performance', 'cost',
  ];
  const order = canonical.toReversed();
  assert.deepEqual(jobOrder(order), canonical);
  assert.deepEqual(pick({}, { order }).picks.map(({ job }) => job), canonical);
});

test('13. Scoring table and minimum bar in SKILL.md match the picker', () => {
  const skill = readFileSync(new URL('../SKILL.md', import.meta.url), 'utf8');
  const section = skill.split(/^## Scoring\r?$/m)[1]?.split(/^## /m)[0];
  assert.ok(section, 'missing Scoring section');
  const table = new Map([...section.matchAll(/^\|[^|]*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|/gm)]
    .map(([, column, points]) => [column, points.replaceAll('**', '')]));

  function numbers(column, pattern) {
    const match = table.get(column)?.match(pattern);
    assert.ok(match, `unrecognized Scoring row: ${column}`);
    return match.slice(1).map((value) => Number(value.replaceAll(',', '').replace('−', '-')));
  }

  const [large, largePoints, medium, mediumPoints, small, smallPoints, unknownStars] = numbers(
    'Stars', /^≥(\d+)k \+(\d+); ≥(\d+)k \+(\d+); ≥(\d+)k \+(\d+); less, 0 \(installed, unknown: \+(\d+)\)$/,
  );
  const [highPercent, highGrowth, highPoints, lowPercent, lowGrowth, lowPoints] = numbers(
    'Stars gained in 30 days', /^≥(\d+)% of stars or ≥([\d,]+) \+(\d+); ≥(\d+)% or ≥([\d,]+) \+(\d+); less, 0 \(unknown: 0\)$/,
  );
  const [perList, max] = numbers('Curated-list mentions', /^\+(\d+) per list, max \+(\d+) \(unknown: 0\)$/);
  const maintained = [...table].find(([column]) => column.startsWith('Maintained:'));
  const stale = [...table].find(([column]) => column.startsWith('Stale:'));
  assert.match(maintained?.[0] ?? '', /^Maintained: ≥\d+ commits in 90 days$/);
  assert.match(stale?.[0] ?? '', /^Stale: no push in \d+ days$/);
  const [commits] = maintained[0].match(/\d+/).map(Number);
  const [days] = stale[0].match(/\d+/).map(Number);

  assert.deepEqual(WEIGHTS, {
    stars: [[large * 1000, largePoints], [medium * 1000, mediumPoints], [small * 1000, smallPoints]],
    unknownStars,
    growth: [[highPercent / 100, highGrowth, highPoints], [lowPercent / 100, lowGrowth, lowPoints]],
    mentions: { perList, max },
    official: numbers('Official vendor (stack jobs)', /^\+(\d+)$/)[0],
    maintained: { commits, points: numbers(maintained[0], /^\+(\d+) \(unknown: 0\)$/)[0] },
    dedicated: numbers('Dedicated to this job', /^\+(\d+) \(the description only mentions it: 0\)$/)[0],
    installed: numbers('Installed', /^\+(\d+) \(no install cost, already trusted\)$/)[0],
    samePack: numbers('Same pack as an earlier pick', /^\+(\d+)$/)[0],
    otherJob: numbers('Fills another open job', /^\+(\d+)$/)[0],
    hooks: numbers('Hooks', /^(−\d+)$/)[0],
    mcp: numbers('MCP server', /^(−\d+)$/)[0],
    stale: { days, points: numbers(stale[0], /^(−\d+)$/)[0] },
  });
  const minimum = section.match(/^\*\*Minimum bar:\*\* a missing candidate needs a total of at least \*\*(\d+)\*\*/m);
  assert.ok(minimum, 'missing documented minimum');
  assert.equal(MIN_TOTAL, Number(minimum[1]));
});

test('14. locked skills keep their jobs out of the matrix and seed Same pack', (t) => {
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

  const fixture = mkdtempSync(join(tmpdir(), 'pick-skills-'));
  t.after(() => rmSync(fixture, { recursive: true }));
  const scripts = join(fixture, 'scripts');
  mkdirSync(scripts);
  for (const file of ['pick.mjs', 'jobs.mjs']) {
    copyFileSync(new URL(file, import.meta.url), join(scripts, file));
  }
  writeFileSync(join(fixture, 'index.json'), JSON.stringify({ generated: '2026-11-28', jobs: {} }));
  const input = join(fixture, 'input.json');
  writeFileSync(input, JSON.stringify({ jobs: ['debug'], installed: [{ name: 'dbg', jobs: ['debug'], locked: true }], drop: [] }));
  const output = execFileSync(process.execPath, [join(scripts, 'pick.mjs'), input], { encoding: 'utf8' });
  assert.match(output, /Set by your CLAUDE.md \(not re-picked\): debug \(dbg\)/);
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
