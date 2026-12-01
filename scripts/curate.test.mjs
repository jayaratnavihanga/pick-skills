import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  assignJobs, dedicatedJobs, growth30, linkedRepos, localMcp, metadataGate, renderIndex, score, topPerJob,
  validFrontmatter,
} from './curate.mjs';

const base = {
  repo: 'a/b', description: 'x', topics: [], stars: 500, pushedAt: '2026-11-01T00:00:00Z',
  archived: false, fork: false, license: 'MIT', growth: 0, mentions: 0, commits90: 0,
  hooks: false, mcp: false,
};
const now = new Date('2026-11-28');

test('metadataGate drops repos that fail any metadata gate', () => {
  assert.equal(metadataGate(base, now), null);
  for (const overrides of [
    { stars: 99 },
    { pushedAt: '2026-05-01T00:00:00Z' },
    { archived: true },
    { fork: true },
    { license: null },
    { license: 'NOASSERTION' },
    { repo: 'x/awesome-skills' },
  ]) {
    assert.ok(metadataGate({ ...base, ...overrides }, now), JSON.stringify(overrides));
  }
});

test('validFrontmatter requires both keys and accepts LF and CRLF', () => {
  const skill = '---\nname: a\ndescription: b\n---\nbody';
  assert.equal(validFrontmatter(skill), true);
  assert.equal(validFrontmatter(skill.replaceAll('\n', '\r\n')), true);
  assert.equal(validFrontmatter('---\nname: a\n---'), false);
  assert.equal(validFrontmatter('name: a\ndescription: b'), false);
});

test('assignJobs finds jobs and stack aliases without counting React Native as React', () => {
  assert.ok(assignJobs({ ...base, repo: 'x/systematic-debugging' }).includes('debug'));

  const paymentJobs = assignJobs({ ...base, repo: 'x/stripe-skills', topics: ['nextjs'] });
  assert.ok(paymentJobs.includes('stack:stripe'));
  assert.ok(paymentJobs.includes('stack:nextjs'));
  assert.deepEqual(assignJobs({ ...base, description: 'Renderers for Vue, React and Svelte' }), []);

  const mobileJobs = assignJobs({ ...base, topics: ['react-native'] });
  assert.ok(mobileJobs.includes('stack:react-native'));
  assert.ok(!mobileJobs.includes('stack:react'));

  assert.deepEqual(assignJobs({ ...base, repo: 'x/foo', description: 'cooking recipes' }), []);
});

test('dedicatedJobs uses the repo name and topics without description matches', () => {
  assert.deepEqual(dedicatedJobs({ ...base, repo: 'x/systematic-debugging' }), ['debug']);
  assert.deepEqual(dedicatedJobs({ ...base, description: 'debug' }), []);
  assert.deepEqual(dedicatedJobs({ ...base, topics: ['debugging', 'react-native'] }), [
    'debug', 'stack:react-native',
  ]);
});

test('growth30 uses the newest qualifying snapshot and floors drops at zero', () => {
  const history = [
    { date: '2026-10-30', stars: { 'a/b': 400 } },
    { date: '2026-11-20', stars: { 'a/b': 480 } },
  ];
  assert.equal(growth30('a/b', 500, history, now), 100);
  assert.equal(growth30('a/b', 500, [], now), 0);
  assert.equal(growth30('a/b', 399, history, now), 0);
  assert.equal(growth30('x/y', 500, history, now), 0);
});

test('score applies the star, list mention and risk weights', () => {
  const repo = { ...base, stars: 1000 };
  const baseline = score(repo);
  assert.equal(baseline, 3);
  assert.equal(baseline - score({ ...repo, hooks: true, mcp: true }), 1.5);
  assert.equal(score({ ...repo, mentions: 2 }) - baseline, 3);
});

test('localMcp counts only servers that run a local command', () => {
  assert.equal(localMcp('{"mcpServers":{"supabase":{"type":"http","url":"https://mcp.supabase.com/mcp?features=docs"}}}'), false);
  assert.equal(localMcp('{"mcpServers":{"x":{"command":"npx","args":["-y","x"]}}}'), true);
  assert.equal(localMcp('{"mcpServers":{"a":{"url":"https://a"},"b":{"command":"node"}}}'), true);
  assert.equal(localMcp('{}'), false);
  assert.equal(localMcp('not json'), true);
});

test('topPerJob caps each job independently and keeps shared repos', () => {
  const rows = [1, 2, 3, 4].map((score) => ({ ...base, jobs: ['debug'], score }));
  rows.push({ ...base, jobs: ['debug', 'review'], score: 5 });

  const byJob = topPerJob(rows, 3);
  assert.deepEqual(byJob.get('debug').map((row) => row.score), [5, 4, 3]);
  assert.deepEqual(byJob.get('review'), [rows[4]]);
  assert.deepEqual([...byJob.keys()], ['debug', 'review']);
});

test('linkedRepos keeps the first spelling and strips GitHub subpaths and .git', () => {
  const markdown = '[a](https://github.com/Foo/Bar) [b](https://github.com/foo/bar/tree/main/x) [c](https://github.com/x/y.git) [d](https://github.com/user-attachments/assets/z)';
  assert.deepEqual(linkedRepos(markdown), ['Foo/Bar', 'x/y']);
  assert.deepEqual(linkedRepos('[file](https://github.com/Foo/Bar/blob/main/SKILL.md)'), ['Foo/Bar']);
});

test('renderIndex marks rows whose tree was truncated', () => {
  const out = renderIndex(new Map([['debug', [{ ...base, description: 'x', truncated: true }]]]), '2026-11-28');
  assert.match(out, /last push 2026-11-01, tree truncated\)$/m);
});

test('renderIndex writes the specified Markdown and cleans descriptions', () => {
  const byJob = new Map([['debug', [{ ...base, description: 'a|b\nc', hooks: true }]]]);

  assert.equal(renderIndex(byJob, '2026-11-28'), [
    '# Skill index',
    '',
    'Generated 2026-11-28 by `scripts/build-index.mjs`: the top 3 repos per job, found on GitHub and scored by stars, star growth, mentions in curated lists, recent commits and risk. **Unvetted third-party code: read a repo before you install it.**',
    '',
    'Install any skill repo with `npx skills add <owner>/<repo>` unless its README says otherwise.',
    '',
    '## debug',
    '',
    '- `a/b`: a b c (★500, +0/30d, 0 lists, 0 commits/90d, last push 2026-11-01, ⚠ hooks)',
    '',
  ].join('\n'));
});
