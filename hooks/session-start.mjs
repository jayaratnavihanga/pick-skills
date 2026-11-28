// SessionStart hook. No "## Skills for this project" section (and no opt-out): tell Claude to run
// pick-skills before other workflow skills. Section present: mention dependencies added since the picks.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readDeps, recordedDeps, addedDeps } from '../skills/pick-skills/scripts/deps.mjs';

const SECTION = /^##\s+Skills for this project\s*$/m;
const OPT_OUT = /<!--\s*pick-skills:\s*off\s*-->/;
const MAX_NAMES = 15;

function read(dir, name) {
  try {
    return readFileSync(join(dir, name), 'utf8');
  } catch {
    return '';
  }
}

export function buildContext(cwd) {
  const text = read(cwd, 'CLAUDE.md') + '\n' + read(cwd, 'AGENTS.md');
  if (OPT_OUT.test(text)) return null;

  if (!SECTION.test(text)) {
    return [
      'pick-skills: this project has no "## Skills for this project" section in CLAUDE.md yet.',
      'When the user starts building or planning work here, invoke the pick-skills skill FIRST, before brainstorming, planning or any other workflow skill, so the right skills are chosen for this project.',
      'Skip it for quick questions or one-off tasks.',
      'If the user says they do not want skill picks for this project, add the line <!-- pick-skills: off --> to CLAUDE.md so this reminder stops.',
    ].join(' ');
  }

  const recorded = recordedDeps(text);
  if (!recorded) return null; // section written before deps were recorded: stay quiet
  const added = addedDeps(readDeps(cwd), recorded);
  if (!added.length) return null;
  const shown = added.slice(0, MAX_NAMES).join(', ') + (added.length > MAX_NAMES ? `, and ${added.length - MAX_NAMES} more` : '');
  return [
    `pick-skills: dependencies added since the skill picks: ${shown}.`,
    'Only if one of them is a major stack piece (framework, database, auth, payments, hosting platform), offer once to re-run pick-skills for it; otherwise say nothing about this.',
    'When the user re-runs or declines, update the <!-- pick-skills deps: ... --> comment in CLAUDE.md to the current list (node <pick-skills base directory>/scripts/deps.mjs).',
  ].join(' ');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    let cwd = process.cwd();
    try {
      const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
      if (input.cwd) cwd = input.cwd;
    } catch {
      // no or bad stdin: fall back to the process cwd
    }
    const context = buildContext(cwd);
    if (context) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: context } }));
  } catch {
    // a broken hook must never block a session
  }
}
