// SessionStart hook: if the project has no "## Skills for this project" section
// (and hasn't opted out), tell Claude to run pick-skills before other workflow skills.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const SECTION = /^##\s+Skills for this project\s*$/m;
const OPT_OUT = /<!--\s*pick-skills:\s*off\s*-->/;

let cwd = process.cwd();
try {
  const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
  if (input.cwd) cwd = input.cwd;
} catch {
  // no or bad stdin: fall back to the process cwd
}

function read(name) {
  try {
    return readFileSync(join(cwd, name), 'utf8');
  } catch {
    return '';
  }
}

const text = read('CLAUDE.md') + '\n' + read('AGENTS.md');
if (SECTION.test(text) || OPT_OUT.test(text)) process.exit(0);

const context = [
  'pick-skills: this project has no "## Skills for this project" section in CLAUDE.md yet.',
  'When the user starts building or planning work here, invoke the pick-skills skill FIRST, before brainstorming, planning or any other workflow skill, so the right skills are chosen for this project.',
  'Skip it for quick questions or one-off tasks.',
  'If the user says they do not want skill picks for this project, add the line <!-- pick-skills: off --> to CLAUDE.md so this reminder stops.',
].join(' ');

process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: context } }));
