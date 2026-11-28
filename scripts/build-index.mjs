#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { contentFlags } from '../skills/pick-skills/scripts/inspect-repos.mjs';
import {
  assignJobs, growth30, linkedRepos, metadataGate, renderIndex, score, topPerJob, validFrontmatter,
} from './curate.mjs';

const topics = ['agent-skills', 'claude-skills', 'claude-code-skills'];
const starBands = ['100..300', '301..1000', '>1000'];
const dayMs = 24 * 60 * 60 * 1000;
const starsFile = new URL('../data/stars.json', import.meta.url);
const indexFile = new URL('../skills/pick-skills/index.md', import.meta.url);

function gh(args, optional = false, attempt = 1) {
  let output;
  try {
    output = execFileSync('gh', ['api', ...args], {
      encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 16 * 1024 * 1024,
    });
  } catch (error) {
    const detail = error.stderr?.trim() || error.message;
    // Network drops (no HTTP status) are retried twice; HTTP errors are not.
    if (attempt < 3 && !/\bHTTP \d{3}\b/.test(detail)) return gh(args, optional, attempt + 1);
    const rateLimited = /rate limit|\bHTTP 429\b/i.test(detail);
    if (optional && !rateLimited && /\bHTTP (403|404|409|451)\b/.test(detail)) return null;
    throw new Error(`${args[0]}: ${detail}`);
  }
  return JSON.parse(output);
}

function readHistory() {
  try {
    return JSON.parse(readFileSync(starsFile, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

// One GraphQL call per 50 repos, mapped to the REST search-item shape; one REST call each would exhaust the Action token.
function lookupMany(repos) {
  const found = new Map();
  for (let i = 0; i < repos.length; i += 50) {
    const chunk = repos.slice(i, i + 50);
    const query = 'query{' + chunk.map((repo, j) => {
      const [owner, name] = repo.split('/');
      return `r${j}:repository(owner:${JSON.stringify(owner)},name:${JSON.stringify(name)}){nameWithOwner owner{login} description stargazerCount pushedAt isArchived isFork licenseInfo{spdxId} repositoryTopics(first:20){nodes{topic{name}}}}`;
    }).join(' ') + '}';
    let res;
    for (let attempt = 1; !res; attempt++) {
      try {
        res = execFileSync('gh', ['api', 'graphql', '-f', `query=${query}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 16 * 1024 * 1024 });
      } catch (error) {
        res = error.stdout; // missing repos come back as partial data plus errors
        // Empty stdout means a network drop: retry twice, like gh().
        if (!res && attempt >= 3) throw new Error(`graphql: ${error.stderr?.trim() || error.message}`);
      }
    }
    const data = JSON.parse(res).data || {};
    chunk.forEach((repo, j) => {
      const r = data[`r${j}`];
      if (!r) return;
      found.set(repo.toLowerCase(), {
        full_name: r.nameWithOwner, owner: { login: r.owner.login }, description: r.description,
        stargazers_count: r.stargazerCount, pushed_at: r.pushedAt, archived: r.isArchived, fork: r.isFork,
        license: r.licenseInfo ? { spdx_id: r.licenseInfo.spdxId } : null,
        topics: r.repositoryTopics.nodes.map((n) => n.topic.name),
      });
    });
  }
  return found;
}

function discover(sources, overrides, since) {
  const candidates = new Map();
  function candidate(repo) {
    const key = repo.toLowerCase();
    if (!candidates.has(key)) candidates.set(key, { repo, sources: new Set() });
    return candidates.get(key);
  }

  for (const topic of topics) {
    for (const band of starBands) {
      for (let page = 1; page <= 10; page++) {
        const query = `topic:${topic}+stars:${band}+pushed:>=${since}+fork:false`;
        const { items } = gh([`search/repositories?q=${query}&per_page=100&page=${page}`]);
        for (const item of items) candidate(item.full_name).metadata ??= item;
        if (items.length < 100) break;
      }
    }
  }

  for (const source of sources) {
    const { content } = gh([`repos/${source}/readme`]);
    const markdown = Buffer.from(content, 'base64').toString('utf8');
    for (const repo of linkedRepos(markdown)) candidate(repo).sources.add(source);
  }
  for (const repo of Object.keys(overrides.add)) candidate(repo);

  const resolved = new Map();
  const excluded = new Set(overrides.exclude.map((repo) => repo.toLowerCase()));
  const jobsByRepo = new Map(Object.entries(overrides.add).map(([repo, jobs]) => [repo.toLowerCase(), jobs]));
  const looked = lookupMany([...candidates.values()].filter((entry) => !entry.metadata).map((entry) => entry.repo));
  let unavailable = 0;
  for (const [requestedKey, entry] of candidates) {
    const metadata = entry.metadata ?? looked.get(requestedKey);
    if (!metadata || metadata.owner.login.toLowerCase() !== requestedKey.split('/')[0]) {
      unavailable++;
      continue;
    }

    // A same-owner rename can resolve to another discovery hit.
    const key = metadata.full_name.toLowerCase();
    if (!resolved.has(key)) resolved.set(key, { metadata, sources: new Set(), excluded: excluded.has(key) });
    const repo = resolved.get(key);
    for (const source of entry.sources) repo.sources.add(source);
    repo.excluded ||= excluded.has(requestedKey);
    repo.aliasJobs ??= jobsByRepo.get(requestedKey);
  }

  const rows = [...resolved].map(([key, { metadata, sources, excluded, aliasJobs }]) => ({
    excluded,
    overrideJobs: jobsByRepo.get(key) ?? aliasJobs,
    row: {
      repo: metadata.full_name,
      description: metadata.description,
      topics: metadata.topics ?? [],
      stars: metadata.stargazers_count,
      pushedAt: metadata.pushed_at,
      archived: metadata.archived,
      fork: metadata.fork,
      license: metadata.license?.spdx_id ?? null,
      growth: 0,
      mentions: sources.size,
      commits90: 0,
      hooks: false,
      mcp: false,
    },
  }));
  return { rows, candidateCount: resolved.size + unavailable };
}

function inspectCandidate(row, commitsSince) {
  const endpoint = `repos/${row.repo}`;
  const tree = gh([`${endpoint}/git/trees/HEAD?recursive=1`], true);
  const skill = tree?.tree.find((entry) => entry.type === 'blob' && /(^|\/)SKILL\.md$/.test(entry.path));
  if (!skill) return null;

  const path = skill.path.split('/').map(encodeURIComponent).join('/');
  const file = gh([`${endpoint}/contents/${path}`], true);
  if (!file?.content || !validFrontmatter(Buffer.from(file.content, 'base64').toString('utf8'))) return null;

  const commits = gh([`${endpoint}/commits?since=${commitsSince}&per_page=100`], true);
  if (!commits) return null;

  const { hooks, mcp } = contentFlags(tree);
  const enriched = { ...row, hooks, mcp, commits90: Math.min(100, commits.length) };
  return { ...enriched, score: score(enriched) };
}

function main() {
  const sources = JSON.parse(readFileSync(new URL('../data/sources.json', import.meta.url), 'utf8'));
  const overrides = JSON.parse(readFileSync(new URL('../data/overrides.json', import.meta.url), 'utf8'));
  const history = readHistory();
  const now = new Date();
  const date = now.toISOString().slice(0, 10);
  const pushedSince = new Date(now - 180 * dayMs).toISOString().slice(0, 10);
  const commitsSince = new Date(now - 90 * dayMs).toISOString();
  const { rows, candidateCount } = discover(sources, overrides, pushedSince);
  const stars = {};
  const preliminary = [];

  for (const { row, excluded, overrideJobs } of rows) {
    // Hand-picked overrides skip only the license gate (official vendor repos often ship without one).
    const reason = metadataGate(row, now);
    if (excluded || (reason && !(overrideJobs && reason === 'no license'))) continue;
    stars[row.repo] = row.stars;

    const jobs = overrideJobs ?? assignJobs(row);
    if (!jobs.length) continue;
    row.growth = growth30(row.repo, row.stars, history, now);
    preliminary.push({ ...row, jobs, score: score(row) });
  }

  const shortlisted = new Set([...topPerJob(preliminary, 6).values()].flat());
  const inspected = [...shortlisted].map((row) => inspectCandidate(row, commitsSince)).filter(Boolean);
  const byJob = topPerJob(inspected, 3);
  const indexRows = [...byJob.values()].flat();
  const distinctRepos = new Set(indexRows.map((row) => row.repo));

  const snapshots = [...history.filter((snapshot) => snapshot.date !== date), { date, stars }]
    .sort((a, b) => a.date.localeCompare(b.date)).slice(-8);
  writeFileSync(indexFile, renderIndex(byJob, date));
  writeFileSync(starsFile, `${JSON.stringify(snapshots, null, 2)}\n`);
  console.log(`index.md: ${indexRows.length} repos in ${byJob.size} jobs from ${candidateCount} candidates; dropped ${candidateCount - distinctRepos.size}`);
}

try {
  main();
} catch (error) {
  console.error(`build-index: ${error.message}`);
  process.exitCode = 1;
}
