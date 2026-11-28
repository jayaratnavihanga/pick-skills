#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { JOBS, jobsInText, stackJobsInText } from './jobs.mjs';

export const WEIGHTS = {
  stars: [[50_000, 3], [10_000, 2], [1000, 1]],
  unknownStars: 1,
  growth: [[0.10, 1000, 2], [0.02, 100, 1]],
  mentions: { perList: 1, max: 2 },
  official: 3,
  maintained: { commits: 10, points: 1 },
  dedicated: 2,
  installed: 3,
  samePack: 2,
  otherJob: 1,
  hooks: -1,
  mcp: -1,
  stale: { days: 90, points: -1 },
};
export const MIN_TOTAL = 4;

const dayMs = 24 * 60 * 60 * 1000;
const dataStacks = ['supabase', 'postgres', 'mongodb', 'redis', 'firebase', 'stripe'];
const vendorAliases = new Map([
  ['nextjs', ['vercel-labs']],
  ['vercel', ['vercel-labs']],
  ['react', ['facebook', 'vercel-labs']],
  ['terraform', ['hashicorp']],
  ['azure', ['microsoft']],
  ['gcp', ['google']],
  ['aws', ['awslabs', 'aws']],
  ['react-native', ['expo']],
]);

export function jobOrder(jobs) {
  const requested = new Set(jobs);
  const allJobs = [...new Set([...JOBS, ...[...jobs].sort()])];
  const order = new Set([
    'clarify', 'plan', 'implement', 'debug', 'review', 'verify',
    ...dataStacks.map((term) => `stack:${term}`),
    'security', 'security-audit',
    ...allJobs.filter((job) => job.startsWith('ui-')),
    'coding-style',
    ...jobs.filter((job) => job.startsWith('stack:')).sort(),
    ...allJobs,
  ]);
  return [...order].filter((job) => requested.has(job));
}

export function isOfficial(repo, job) {
  if (!repo || !job.startsWith('stack:')) return false;
  const owner = repo.split('/')[0].toLowerCase();
  const term = job.slice('stack:'.length);
  return owner === term || (vendorAliases.get(term)?.includes(owner) ?? false);
}

function scoreCandidate(candidate, indexed, job, { dedicated, samePack, otherJob, now }) {
  const { installed, repo } = candidate;
  const { stars, growth, mentions, commits90, hooks, mcp, pushedAt } = indexed ?? {};
  const starBucket = WEIGHTS.stars.find(([threshold]) => stars >= threshold);
  const growthBucket = WEIGHTS.growth.find(([ratio, count]) => growth >= count || growth >= stars * ratio);
  const points = {
    stars: indexed ? (starBucket?.[1] ?? 0) : WEIGHTS.unknownStars,
    growth: growthBucket?.[2] ?? 0,
    mentions: Math.min((mentions ?? 0) * WEIGHTS.mentions.perList, WEIGHTS.mentions.max),
    official: indexed && isOfficial(repo, job) ? WEIGHTS.official : 0,
    maintained: commits90 >= WEIGHTS.maintained.commits ? WEIGHTS.maintained.points : 0,
    dedicated: dedicated ? WEIGHTS.dedicated : 0,
    installed: installed ? WEIGHTS.installed : 0,
    samePack: samePack ? WEIGHTS.samePack : 0,
    otherJob: otherJob ? WEIGHTS.otherJob : 0,
    hooks: !installed && hooks ? WEIGHTS.hooks : 0,
    mcp: !installed && mcp ? WEIGHTS.mcp : 0,
    stale: !installed && now - Date.parse(pushedAt) > WEIGHTS.stale.days * dayMs ? WEIGHTS.stale.points : 0,
  };
  const total = Object.values(points).reduce((sum, value) => sum + value, 0);
  return { ...candidate, points, total, score: indexed?.score ?? 0 };
}

function compareRows(a, b) {
  return b.total - a.total
    || Number(b.installed) - Number(a.installed)
    || Number(b.points.official > 0) - Number(a.points.official > 0)
    || b.score - a.score
    || a.name.localeCompare(b.name, 'en');
}

export function pickAll(input, index, now = new Date()) {
  const lockedSkills = input.installed.filter((skill) => skill.locked === true);
  const locked = [];
  const jobs = [];
  for (const job of jobOrder(input.jobs)) {
    const names = lockedSkills.filter((skill) => skill.jobs.includes(job)).map(({ name }) => name);
    if (names.length) locked.push({ job, names });
    else jobs.push(job);
  }
  const dropped = new Set(input.drop.map((repo) => repo.toLowerCase()));
  const installed = input.installed.filter((skill) => !dropped.has(skill.repo?.toLowerCase()));
  const indexedByRepo = new Map();
  for (const [job, candidates] of Object.entries(index.jobs)) {
    for (const candidate of candidates) {
      const key = candidate.repo.toLowerCase();
      if (dropped.has(key)) continue;
      if (!indexedByRepo.has(key)) indexedByRepo.set(key, new Map());
      indexedByRepo.get(key).set(job, candidate);
    }
  }

  const packByRepo = new Map(installed.filter(({ repo, pack }) => repo && pack)
    .map(({ repo, pack }) => [repo.toLowerCase(), pack]));
  const packKey = ({ pack, repo, name }) => {
    const knownPack = pack || packByRepo.get(repo?.toLowerCase());
    if (knownPack) return `pack:${knownPack.toLowerCase()}`;
    return repo ? `repo:${repo.toLowerCase()}` : `skill:${name.toLowerCase()}`;
  };

  const earlierPacks = new Set(lockedSkills.map(packKey));
  const rows = new Map();
  const picks = [];
  const groups = new Map();
  const losingSkills = new Map();
  for (const [position, job] of jobs.entries()) {
    const openJobs = jobs.slice(position + 1);
    const jobSkills = installed.filter((skill) => skill.jobs.includes(job));
    const installedRepos = new Set(jobSkills.map((skill) => skill.repo?.toLowerCase()));
    const candidates = [];

    for (const { name, pack, repo, jobs: skillJobs } of jobSkills) {
      const matches = indexedByRepo.get(repo?.toLowerCase());
      const indexed = matches?.get(job) ?? matches?.values().next().value;
      const skillName = name.split(':').at(-1).replace(/[-_]/g, ' ');
      const nameJobs = job.startsWith('stack:') ? stackJobsInText(skillName) : jobsInText(skillName);
      const candidate = { name, pack, repo, installed: true };
      candidates.push(scoreCandidate(candidate, indexed, job, {
        dedicated: matches?.get(job)?.dedicated || nameJobs.includes(job),
        samePack: earlierPacks.has(packKey(candidate)),
        otherJob: openJobs.some((other) => skillJobs.includes(other)),
        now,
      }));
    }

    for (const indexed of index.jobs[job] ?? []) {
      const { repo } = indexed;
      const key = repo.toLowerCase();
      if (dropped.has(key) || installedRepos.has(key)) continue;
      const candidate = { name: repo, repo, installed: false };
      candidates.push(scoreCandidate(candidate, indexed, job, {
        dedicated: indexed.dedicated || job.startsWith('stack:'),
        samePack: earlierPacks.has(packKey(candidate)),
        otherJob: openJobs.some((other) => indexedByRepo.get(key).has(other)),
        now,
      }));
    }

    candidates.sort(compareRows);
    rows.set(job, candidates);
    const winner = candidates.find((row) => row.installed || row.total >= MIN_TOTAL) ?? null;
    picks.push({ job, winner, best: candidates[0] ?? null });
    if (!winner) continue;

    const key = packKey(winner);
    for (const row of candidates) {
      if (!row.installed || row.total === winner.total || packKey(row) === key) continue;
      if (!losingSkills.has(row.name)) losingSkills.set(row.name, { name: row.name, jobs: [] });
      losingSkills.get(row.name).jobs.push(job);
    }

    earlierPacks.add(key);
    const groupKey = `${winner.installed}:${key}`;
    if (!groups.has(groupKey)) {
      const { name, pack, repo, installed } = winner;
      groups.set(groupKey, { name, pack, repo, installed, names: [], jobs: [] });
    }
    const group = groups.get(groupKey);
    if (!group.names.includes(winner.name)) group.names.push(winner.name);
    group.jobs.push(job);
  }

  const grouped = [...groups.values()];
  const use = grouped.slice(0, 5);
  const optional = grouped.slice(5);
  return { rows, picks, use, optional, dontUse: [...losingSkills.values()], locked };
}

const columns = [
  ['stars', 'Stars'], ['growth', 'Growth'], ['mentions', 'List mentions'],
  ['official', 'Official vendor'], ['maintained', 'Maintained'], ['dedicated', 'Dedicated'],
  ['installed', 'Installed'], ['samePack', 'Same pack'], ['otherJob', 'Another open job'],
  ['hooks', 'Hooks'], ['mcp', 'MCP'], ['stale', 'Stale'],
];

function decidingColumn(winner, runner) {
  if (!runner) return 'Only candidate';
  if (winner.total === runner.total) {
    if (winner.installed !== runner.installed) return 'Installed (tie-break)';
    if ((winner.points.official > 0) !== (runner.points.official > 0)) return 'Official vendor (tie-break)';
    if (winner.score !== runner.score) return 'Raw index score (tie-break)';
    return 'Name (tie-break)';
  }

  let biggestGap = 0;
  let deciding = '';
  for (const [key, label] of columns) {
    const gap = winner.points[key] - runner.points[key];
    if (gap > biggestGap) {
      biggestGap = gap;
      deciding = label;
    }
  }
  return deciding;
}

export function formatMatrix(result, { full = false } = {}) {
  const describe = (row) => row ? `${row.name} (${row.total})` : '—';
  const lines = [];
  if (full) {
    const header = ['Job', 'Candidate', ...columns.map(([, label]) => label), 'Total'];
    lines.push(header.join(' | '), header.map(() => '---').join(' | '));
    for (const [job, candidates] of result.rows) {
      for (const { name, points, total } of candidates) {
        lines.push([job, name, ...columns.map(([key]) => points[key]), total].join(' | '));
      }
    }
  } else {
    lines.push('Job | Pick (total) | Runner-up (total) | Deciding column', '--- | --- | --- | ---');
    for (const { job, winner, best } of result.picks) {
      if (!winner) {
        const description = best ? `${best.name}, ${best.total}` : '—';
        lines.push(`${job} | No strong skill (best: ${description}) | — | ${best ? 'Minimum bar' : '—'}`);
        continue;
      }
      const runner = result.rows.get(job).find((row) => row !== winner);
      lines.push([job, describe(winner), describe(runner), decidingColumn(winner, runner)].join(' | '));
    }
  }
  return lines.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [file, flag, ...extra] = process.argv.slice(2);
  if (!file || (flag !== undefined && flag !== '--full') || extra.length) {
    console.error('usage: node pick.mjs <input.json> [--full]');
    process.exitCode = 2;
  } else {
    try {
      const input = JSON.parse(readFileSync(file, 'utf8'));
      const index = JSON.parse(readFileSync(new URL('../index.json', import.meta.url), 'utf8'));
      const result = pickAll(input, index);
      console.log(formatMatrix(result, { full: flag === '--full' }));
      for (const { job, winner, best } of result.picks) {
        if (winner) continue;
        const description = best ? `${best.name}, ${best.total}` : '—';
        console.log(`No strong skill for ${job} (best: ${description})`);
      }
      if (result.locked.length) {
        const locked = result.locked.map(({ job, names }) => `${job} (${names.join(', ')})`);
        console.log(`\nSet by your CLAUDE.md (not re-picked): ${locked.join('; ')}`);
      }
      for (const [label, picks] of [['Use', result.use], ['Optional', result.optional]]) {
        if (picks.length === 0) continue;
        console.log(`\n${label}:`);
        for (const pick of picks) {
          const status = pick.installed ? 'installed' : 'missing';
          console.log(`- ${pick.names.join(', ')} — ${pick.jobs.join(', ')} — ${status}`);
        }
      }
      if (result.dontUse.length) {
        const overlaps = result.dontUse.map(({ name, jobs }) => `${name} (${jobs.join(', ')})`);
        console.log(`\nDon't use here: ${overlaps.join('; ')}`);
      }
    } catch (error) {
      console.error(`pick: ${error.message}`);
      process.exitCode = 1;
    }
  }
}
