#!/usr/bin/env node
// Rebuilds skills/pick-skills/index.md from data/repos.json using live GitHub data.
// Needs the GitHub CLI (`gh auth login`). Run: node scripts/build-index.js
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const repos = JSON.parse(fs.readFileSync(path.join(root, 'data/repos.json'), 'utf8'));
// Lists of links, not skills: shown for reading, never offered as installs.
const READING = new Set(['Directories', 'Guides']);
const STALE_DAYS = 365;

function lookup(chunk) {
  const q = 'query{' + chunk.map(({ repo }, i) => {
    const [owner, name] = repo.split('/');
    return `r${i}:repository(owner:${JSON.stringify(owner)},name:${JSON.stringify(name)}){nameWithOwner description isArchived pushedAt}`;
  }).join(' ') + '}';
  let res;
  try {
    res = execFileSync('gh', ['api', 'graphql', '-f', 'query=' + q], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch (e) {
    res = e.stdout; // missing repos come back as partial data plus errors
  }
  const data = (res && JSON.parse(res).data) || {};
  return chunk.map((r, i) => ({ ...r, gh: data['r' + i] || null }));
}

const rows = [];
for (let i = 0; i < repos.length; i += 50) rows.push(...lookup(repos.slice(i, i + 50)));

const now = Date.now();
const clean = (s) => (s || 'No description.').replace(/[\r\n|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140);
const byCat = new Map();
const skipped = [];
for (const r of rows) {
  if (!r.gh || r.gh.isArchived) { skipped.push(r.repo); continue; }
  const stale = (now - Date.parse(r.gh.pushedAt)) / 864e5 > STALE_DAYS;
  if (!byCat.has(r.category)) byCat.set(r.category, []);
  byCat.get(r.category).push({ repo: r.gh.nameWithOwner, what: clean(r.gh.description), pushed: r.gh.pushedAt.slice(0, 10), stale });
}

const date = new Date().toISOString().slice(0, 10);
let md = `# Skill index\n\nGenerated ${date} by \`scripts/build-index.js\`. Repo list based on the brochbuilds.com/skills database and VoltAgent/awesome-agent-skills; descriptions are each repo's own GitHub description.\nOrder inside a category: Broch Builds repos first (most-starred first when taken), then VoltAgent additions in list order. **Unvetted third-party code: read a repo before you install it.**\n\nInstall any skill repo with \`npx skills add <owner>/<repo>\` unless its README says otherwise. Rows marked _stale_ have had no push in over a year.\n`;
const cats = [...byCat.keys()].sort((a, b) => (READING.has(a) - READING.has(b)) || a.localeCompare(b));
for (const cat of cats) {
  md += `\n## ${cat}${READING.has(cat) ? ' (reading lists, not installs)' : ''}\n\n`;
  for (const r of byCat.get(cat)) md += `- \`${r.repo}\`: ${r.what} (last push ${r.pushed}${r.stale ? ', _stale_' : ''})\n`;
}
fs.writeFileSync(path.join(root, 'skills/pick-skills/index.md'), md);
console.log(`index.md: ${rows.length - skipped.length} repos in ${cats.length} categories; skipped (missing or archived): ${skipped.join(' ') || 'none'}`);
