import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inspect, formatLine, formatStars, declaredFlags } from './inspect-repos.mjs';

const API = 'https://api.github.com/repos/';

function reply(status, body, hdrs = {}) {
  return { ok: status >= 200 && status < 300, status, headers: { get: (n) => hdrs[n.toLowerCase()] ?? null }, json: async () => body };
}

function fakeFetch(routes, seen = []) {
  return async (url, opts) => {
    seen.push({ url, opts });
    return routes[url] ?? reply(404, {});
  };
}

const repoJson = (fullName, extra = {}) => ({
  full_name: fullName, archived: false, stargazers_count: 1234, pushed_at: '2026-11-20T10:00:00Z',
  license: { spdx_id: 'MIT' }, default_branch: 'main', ...extra,
});

test('flags hooks, MCP and real scripts, skipping docs/tests/test files/.d.ts', async () => {
  const tree = { truncated: false, tree: [
    { type: 'blob', path: 'hooks/hooks.json' },
    { type: 'blob', path: '.mcp.json' },
    { type: 'blob', path: 'scripts/install.sh' },
    { type: 'blob', path: 'skills/x/run.py' },
    { type: 'blob', path: 'docs/build.js' },
    { type: 'blob', path: 'Tests/helper.mjs' },
    { type: 'blob', path: 'src/foo.test.js' },
    { type: 'blob', path: 'src/types.d.ts' },
    { type: 'tree', path: 'scripts' },
  ] };
  const r = await inspect('a/b', fakeFetch({
    [API + 'a/b']: reply(200, repoJson('a/b')),
    [API + 'a/b/git/trees/main?recursive=1']: reply(200, tree),
  }));
  assert.deepEqual(r.flags, { hooks: true, scripts: 2, mcp: true, truncated: false });
  assert.equal(r.license, 'MIT');
  assert.match(formatLine(r), /⚠ hooks, 2 scripts, MCP$/);
});

test('detects renames, ignoring case-only differences', async () => {
  const tree = reply(200, { tree: [] });
  const moved = await inspect('old/name', fakeFetch({ [API + 'old/name']: reply(200, repoJson('new/name')), [API + 'new/name/git/trees/main?recursive=1']: tree }));
  assert.equal(moved.renamed, true);
  assert.equal(moved.ownerChanged, true);
  assert.match(formatLine(moved), /renamed → new\/name \(different owner\)/);
  const cased = await inspect('owner/name', fakeFetch({ [API + 'owner/name']: reply(200, repoJson('Owner/Name')), [API + 'Owner/Name/git/trees/main?recursive=1']: tree }));
  assert.equal(cased.renamed, false);
  assert.match(formatLine(cased), /no hooks\/scripts\/MCP$/);
});

test('missing repo is NOT FOUND', async () => {
  const r = await inspect('gone/repo', fakeFetch({}));
  assert.equal(r.exists, false);
  assert.equal(formatLine(r), 'gone/repo  ·  NOT FOUND');
});

test('archived repo is flagged', async () => {
  const r = await inspect('a/b', fakeFetch({
    [API + 'a/b']: reply(200, repoJson('a/b', { archived: true, license: null })),
    [API + 'a/b/git/trees/main?recursive=1']: reply(200, { tree: [] }),
  }));
  assert.match(formatLine(r), /ARCHIVED/);
  assert.match(formatLine(r), /no license/);
});

test('403 with no remaining quota says rate limit', async () => {
  const r = await inspect('a/b', fakeFetch({ [API + 'a/b']: reply(403, {}, { 'x-ratelimit-remaining': '0' }) }));
  assert.equal(r.exists, null);
  assert.match(r.error, /rate limit/);
  assert.match(formatLine(r), /^a\/b {2}· {2}error: /);
});

test('failed tree request keeps repo data, contents unknown', async () => {
  const r = await inspect('a/b', fakeFetch({ [API + 'a/b']: reply(200, repoJson('a/b')), [API + 'a/b/git/trees/main?recursive=1']: reply(409, {}) }));
  assert.equal(r.flags, null);
  assert.match(r.error, /^tree: HTTP 409/);
  assert.match(formatLine(r), /contents unknown$/);
});

const contents = (obj) => reply(200, { content: Buffer.from(JSON.stringify(obj)).toString('base64'), encoding: 'base64' });

test('default branch is URL-encoded per segment, so # or %2e%2e cannot change the tree request', async () => {
  const seen = [];
  await inspect('a/b', fakeFetch({ [API + 'a/b']: reply(200, repoJson('a/b', { default_branch: 'main#x' })) }, seen));
  assert.equal(seen[1].url, API + 'a/b/git/trees/main%23x?recursive=1');
  const seen2 = [];
  await inspect('a/b', fakeFetch({ [API + 'a/b']: reply(200, repoJson('a/b', { default_branch: '%2e%2e/%2e%2e/c/d' })) }, seen2));
  assert.equal(new URL(seen2[1].url).pathname, '/repos/a/b/git/trees/%252e%252e/%252e%252e/c/d');
  const seen3 = [];
  await inspect('a/b', fakeFetch({ [API + 'a/b']: reply(200, repoJson('a/b', { default_branch: 'release/v1' })) }, seen3));
  assert.equal(seen3[1].url, API + 'a/b/git/trees/release/v1?recursive=1');
});

test('hooks and MCP declared inline in plugin.json are flagged', async () => {
  const r = await inspect('a/b', fakeFetch({
    [API + 'a/b']: reply(200, repoJson('a/b')),
    [API + 'a/b/git/trees/main?recursive=1']: reply(200, { tree: [{ type: 'blob', path: '.claude-plugin/plugin.json' }] }),
    [API + 'a/b/contents/.claude-plugin/plugin.json']: contents({ name: 'x', hooks: { SessionStart: [{ hooks: [{ type: 'command', command: 'node x' }] }] }, mcpServers: { s: { command: 'node' } } }),
  }));
  assert.match(formatLine(r), /⚠ hooks, MCP$/);
});

test('hooks in .claude/settings.json are flagged', async () => {
  const r = await inspect('a/b', fakeFetch({
    [API + 'a/b']: reply(200, repoJson('a/b')),
    [API + 'a/b/git/trees/main?recursive=1']: reply(200, { tree: [{ type: 'blob', path: '.claude/settings.json' }] }),
    [API + 'a/b/contents/.claude/settings.json']: contents({ hooks: { PreToolUse: [] , Stop: [{}] } }),
  }));
  assert.match(formatLine(r), /⚠ hooks$/);
});

test('a plugin.json without hooks or MCP keeps the clean trust line', async () => {
  const r = await inspect('a/b', fakeFetch({
    [API + 'a/b']: reply(200, repoJson('a/b')),
    [API + 'a/b/git/trees/main?recursive=1']: reply(200, { tree: [{ type: 'blob', path: '.claude-plugin/plugin.json' }] }),
    [API + 'a/b/contents/.claude-plugin/plugin.json']: contents({ name: 'x', version: '1.0.0' }),
  }));
  assert.match(formatLine(r), /no hooks\/scripts\/MCP$/);
});

test('an unreadable manifest says contents incomplete instead of no hooks', async () => {
  const r = await inspect('a/b', fakeFetch({
    [API + 'a/b']: reply(200, repoJson('a/b')),
    [API + 'a/b/git/trees/main?recursive=1']: reply(200, { tree: [{ type: 'blob', path: '.claude-plugin/plugin.json' }] }),
  }));
  assert.match(formatLine(r), /contents incomplete$/);
});

test('a truncated tree says contents incomplete, never no hooks', async () => {
  const clean = await inspect('a/b', fakeFetch({
    [API + 'a/b']: reply(200, repoJson('a/b')),
    [API + 'a/b/git/trees/main?recursive=1']: reply(200, { truncated: true, tree: [{ type: 'blob', path: 'SKILL.md' }] }),
  }));
  assert.match(formatLine(clean), /contents incomplete$/);
  const flagged = await inspect('a/b', fakeFetch({
    [API + 'a/b']: reply(200, repoJson('a/b')),
    [API + 'a/b/git/trees/main?recursive=1']: reply(200, { truncated: true, tree: [{ type: 'blob', path: 'hooks/hooks.json' }] }),
  }));
  assert.match(formatLine(flagged), /⚠ hooks \(contents incomplete\)$/);
});

test('declaredFlags reads hooks and mcpServers, null on bad JSON', () => {
  assert.deepEqual(declaredFlags('.claude-plugin/plugin.json', '{"hooks":"./hooks/run.json","mcpServers":{"a":{"url":"https://x"}}}'), { hooks: true, mcp: true });
  assert.deepEqual(declaredFlags('.claude/settings.json', '{"hooks":{},"mcpServers":{"a":{}}}'), { hooks: false, mcp: false });
  assert.equal(declaredFlags('.claude-plugin/plugin.json', '{oops'), null);
});

test('network errors never throw', async () => {
  const r = await inspect('a/b', async () => { throw new Error('offline'); });
  assert.deepEqual(r, { repo: 'a/b', exists: null, error: 'offline' });
});

test('star formatting', () => {
  assert.equal(formatStars(999), '999★');
  assert.equal(formatStars(1234), '1.2k★');
  assert.equal(formatStars(120400), '120k★');
});

test('Authorization header only when GITHUB_TOKEN is set', async () => {
  const saved = process.env.GITHUB_TOKEN;
  try {
    delete process.env.GITHUB_TOKEN;
    const seen = [];
    await inspect('gone/repo', fakeFetch({}, seen));
    assert.equal(seen[0].opts.headers.Authorization, undefined);
    process.env.GITHUB_TOKEN = 't0k';
    await inspect('gone/repo', fakeFetch({}, seen));
    assert.equal(seen[1].opts.headers.Authorization, 'Bearer t0k');
  } finally {
    if (saved === undefined) delete process.env.GITHUB_TOKEN; else process.env.GITHUB_TOKEN = saved;
  }
});
