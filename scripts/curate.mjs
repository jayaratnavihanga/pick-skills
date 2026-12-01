import { JOBS, STACKS, jobsInText, stackJobsInText } from '../skills/pick-skills/scripts/jobs.mjs';

export { JOBS, STACKS };

const dayMs = 24 * 60 * 60 * 1000;

export function metadataGate(r, now) {
  if (r.stars < 100) return 'fewer than 100 stars';
  if (now - Date.parse(r.pushedAt) > 180 * dayMs) return 'last push older than 180 days';
  if (r.archived) return 'archived';
  if (r.fork) return 'fork';
  if (!r.license || r.license === 'NOASSERTION') return 'no license';
  if (/awesome/i.test(r.repo.split('/')[1])) return 'awesome list';
  return null;
}

export function validFrontmatter(text) {
  const lines = text.split(/\r?\n/);
  if (!/^\uFEFF?---[ \t]*$/.test(lines[0])) return false;

  const end = lines.findIndex((line, index) => index > 0 && /^---[ \t]*$/.test(line));
  if (end === -1) return false;

  const frontmatter = lines.slice(1, end);
  return frontmatter.some((line) => line.startsWith('name:'))
    && frontmatter.some((line) => line.startsWith('description:'));
}

function repoName(r) {
  return r.repo.split('/')[1].replace(/[-_]/g, ' ');
}

export function assignJobs(r) {
  const name = repoName(r);
  const topics = r.topics.join(' ');
  const jobs = jobsInText(`${name} ${r.description ?? ''} ${topics}`);
  // Stacks only from name and topics: descriptions list every framework a tool touches.
  return [...jobs, ...stackJobsInText(`${name} ${topics}`)];
}

export function dedicatedJobs(r) {
  const text = `${repoName(r)} ${r.topics.join(' ')}`;
  return [...jobsInText(text), ...stackJobsInText(text)];
}

export function growth30(repo, stars, history, now) {
  const cutoff = now - 21 * dayMs;
  let newestDate = -Infinity;
  let newestSnapshot;
  for (const snapshot of history) {
    const date = Date.parse(snapshot.date);
    if (date <= cutoff && date > newestDate) {
      newestDate = date;
      newestSnapshot = snapshot;
    }
  }
  const previousStars = newestSnapshot?.stars[repo];
  return Math.max(0, stars - (previousStars ?? stars));
}

// A hosted MCP server (url only) runs nothing on the user's machine; only a local command counts as risk.
export function localMcp(text) {
  try {
    const servers = Object.values(JSON.parse(text)?.mcpServers ?? {});
    return servers.some((server) => typeof server?.command === 'string');
  } catch {
    return true;
  }
}

export function score(r) {
  const risk = (r.hooks ? 1 : 0) + (r.mcp ? 0.5 : 0);
  return Math.log10(r.stars) + 2 * Math.log10(1 + r.growth) + 1.5 * r.mentions
    + Math.log10(1 + r.commits90) - risk;
}

export function topPerJob(rows, n) {
  const groups = new Map();
  for (const row of rows) {
    for (const job of row.jobs) {
      if (!groups.has(job)) groups.set(job, []);
      groups.get(job).push(row);
    }
  }

  const stackJobs = [...groups.keys()].filter((job) => job.startsWith('stack:')).sort();
  const byJob = new Map();
  for (const job of [...JOBS, ...stackJobs]) {
    const group = groups.get(job);
    if (group) byJob.set(job, group.sort((a, b) => b.score - a.score).slice(0, n));
  }
  return byJob;
}

const ignoredOwners = new Set(['orgs', 'topics', 'sponsors', 'features', 'marketplace', 'apps', 'user-attachments']);

export function linkedRepos(markdown) {
  const repos = new Map();
  const links = /(?<![\w./@:-])(?:https?:\/\/|\/\/)?github\.com\/([a-z\d-]+)\/([\w.-]+)/gi;
  for (const [, owner, name] of markdown.matchAll(links)) {
    if (ignoredOwners.has(owner.toLowerCase())) continue;
    const repoName = name.replace(/\.git$/i, '');
    if (!repoName) continue;
    const repo = `${owner}/${repoName}`;
    const key = repo.toLowerCase();
    if (!repos.has(key)) repos.set(key, repo);
  }
  return [...repos.values()];
}

export function renderIndex(byJob, date) {
  const lines = [
    '# Skill index',
    '',
    `Generated ${date} by \`scripts/build-index.mjs\`: the top 3 repos per job, found on GitHub and scored by stars, star growth, mentions in curated lists, recent commits and risk. **Unvetted third-party code: read a repo before you install it.**`,
    '',
    'Install any skill repo with `npx skills add <owner>/<repo>` unless its README says otherwise.',
  ];

  for (const [job, rows] of byJob) {
    lines.push('', `## ${job}`, '');
    for (const r of rows) {
      const cleaned = (r.description ?? '').replace(/[|\s]+/g, ' ').trim();
      const description = [...cleaned].slice(0, 140).join('') || 'No description.';
      const lastPush = r.pushedAt.slice(0, 10);
      const flags = `${r.dedicated ? ', dedicated' : ''}${r.hooks ? ', ⚠ hooks' : ''}${r.mcp ? ', MCP' : ''}${r.truncated ? ', tree truncated' : ''}`;
      lines.push(`- \`${r.repo}\`: ${description} (★${r.stars}, +${r.growth}/30d, ${r.mentions} lists, ${r.commits90} commits/90d, last push ${lastPush}${flags})`);
    }
  }
  return `${lines.join('\n')}\n`;
}
