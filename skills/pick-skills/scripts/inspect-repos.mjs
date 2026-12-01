#!/usr/bin/env node
// Trust signals and risky contents of skill repos, before anyone installs them.
// Usage: node inspect-repos.mjs owner/repo [owner/repo ...]   (set GITHUB_TOKEN for a higher rate limit)
import { pathToFileURL } from 'node:url';

const API = 'https://api.github.com/repos/';
const SCRIPT_EXT = /\.(sh|bash|ps1|py|js|mjs|cjs|ts)$/i;
const SKIP_DIR = new Set(['docs', 'doc', 'test', 'tests', '__tests__', 'example', 'examples', 'fixtures', 'node_modules']);

function headers() {
  const h = { Accept: 'application/vnd.github+json', 'User-Agent': 'pick-skills' };
  if (process.env.GITHUB_TOKEN) h.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  return h;
}

function httpError(res) {
  const limited = res.status === 403 && res.headers?.get?.('x-ratelimit-remaining') === '0';
  return `HTTP ${res.status}${limited ? ' rate limit reached (set GITHUB_TOKEN)' : ''}`;
}

function isScript(path) {
  if (!SCRIPT_EXT.test(path) || /\.d\.ts$/i.test(path)) return false;
  const parts = path.split('/');
  const file = parts.pop();
  if (/\.(test|spec)\./i.test(file)) return false;
  return !parts.some((dir) => SKIP_DIR.has(dir.toLowerCase()));
}

// Files that can declare hooks or MCP servers without a hooks.json or .mcp.json beside them.
const MANIFEST = /(^|\/)(\.claude-plugin\/plugin\.json|\.claude\/settings(\.local)?\.json)$/;
const MAX_MANIFESTS = 5;
const declared = (v) => (typeof v === 'string' ? v.length > 0 : Boolean(v) && typeof v === 'object' && Object.keys(v).length > 0);
export const encodePath = (path) => path.split('/').map(encodeURIComponent).join('/');

export function manifestPaths(tree) {
  return (tree.tree || []).filter((e) => e.type === 'blob' && MANIFEST.test(e.path)).map((e) => e.path);
}

// Hooks or MCP servers a manifest declares inline; null when it is not valid JSON.
export function declaredFlags(path, text) {
  try {
    const j = JSON.parse(text);
    return { hooks: declared(j?.hooks), mcp: /plugin\.json$/.test(path) && declared(j?.mcpServers) };
  } catch {
    return null;
  }
}

export function contentFlags(tree) {
  const blobs = (tree.tree || []).filter((e) => e.type === 'blob').map((e) => e.path);
  return {
    hooks: blobs.some((p) => /(^|\/)hooks\.json$/.test(p)),
    scripts: blobs.filter(isScript).length,
    mcp: blobs.some((p) => /(^|\/)\.mcp\.json$/.test(p)),
    truncated: Boolean(tree.truncated),
  };
}

export async function inspect(repo, fetchFn = fetch) {
  try {
    const res = await fetchFn(API + repo, { headers: headers() });
    if (res.status === 404) return { repo, exists: false };
    if (!res.ok) return { repo, exists: null, error: httpError(res) };
    const j = await res.json();
    const fullName = j.full_name;
    const license = j.license?.spdx_id;
    const out = {
      repo,
      exists: true,
      fullName,
      renamed: fullName.toLowerCase() !== repo.toLowerCase(),
      ownerChanged: fullName.split('/')[0].toLowerCase() !== repo.split('/')[0].toLowerCase(),
      archived: Boolean(j.archived),
      stars: j.stargazers_count,
      pushed: (j.pushed_at || '').slice(0, 10),
      license: !license ? null : license === 'NOASSERTION' ? 'other' : license,
      flags: null,
    };
    const tres = await fetchFn(`${API}${fullName}/git/trees/${encodePath(j.default_branch)}?recursive=1`, { headers: headers() });
    if (!tres.ok) return { ...out, error: `tree: ${httpError(tres)}` };
    const tree = await tres.json();
    const flags = contentFlags(tree);
    const paths = manifestPaths(tree);
    if (paths.length > MAX_MANIFESTS) flags.unreadable = true;
    for (const path of paths.slice(0, MAX_MANIFESTS)) {
      const mres = await fetchFn(`${API}${fullName}/contents/${encodePath(path)}`, { headers: headers() });
      const file = mres.ok ? await mres.json() : null;
      const found = file?.content ? declaredFlags(path, Buffer.from(file.content, 'base64').toString('utf8')) : null;
      if (!found) flags.unreadable = true;
      else {
        flags.hooks ||= found.hooks;
        flags.mcp ||= found.mcp;
      }
    }
    return { ...out, flags };
  } catch (e) {
    return { repo, exists: null, error: e.message };
  }
}

export function formatStars(n) {
  if (n < 1000) return `${n}★`;
  if (n < 10000) return `${(n / 1000).toFixed(1)}k★`;
  return `${Math.floor(n / 1000)}k★`;
}

export function formatLine(r) {
  if (r.exists === false) return `${r.repo}  ·  NOT FOUND`;
  if (!r.exists) return `${r.repo}  ·  error: ${r.error}`;
  const parts = [r.repo];
  if (r.renamed) parts.push(`renamed → ${r.fullName}${r.ownerChanged ? ' (different owner)' : ''}`);
  if (r.archived) parts.push('ARCHIVED');
  parts.push(formatStars(r.stars), `pushed ${r.pushed}`, r.license || 'no license');
  if (!r.flags) {
    parts.push('contents unknown');
  } else {
    const found = [r.flags.hooks && 'hooks', r.flags.scripts > 0 && `${r.flags.scripts} scripts`, r.flags.mcp && 'MCP'].filter(Boolean);
    // A partial tree or an unread manifest cannot prove absence.
    const incomplete = r.flags.truncated || r.flags.unreadable;
    if (found.length) parts.push(`⚠ ${found.join(', ')}${incomplete ? ' (contents incomplete)' : ''}`);
    else parts.push(incomplete ? 'contents incomplete' : 'no hooks/scripts/MCP');
  }
  return parts.join('  ·  ');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const repos = process.argv.slice(2);
  if (!repos.length) {
    console.error('usage: node inspect-repos.mjs owner/repo [owner/repo ...]');
    process.exit(2);
  }
  for (const repo of repos) console.log(formatLine(await inspect(repo))); // sequential: gentle on rate limits
}
