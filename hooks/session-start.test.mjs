import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildContext } from './session-start.mjs';

function project(files) {
  const dir = mkdtempSync(join(tmpdir(), 'pick-skills-hook-'));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  return dir;
}

const section = (deps) => `# App\n\n## Skills for this project\nPicked by pick-skills.\n${deps === undefined ? '' : `<!-- pick-skills deps: ${deps} -->\n`}`;
const pkg = (deps) => JSON.stringify({ dependencies: Object.fromEntries(deps.map((d) => [d, '1'])) });

test('no section: reminder to run pick-skills first', () => {
  assert.match(buildContext(project({})), /invoke the pick-skills skill FIRST/);
});

test('opt-out line silences everything', () => {
  assert.equal(buildContext(project({ 'CLAUDE.md': '# App\n<!-- pick-skills: off -->\n' })), null);
});

test('section with the same deps: silent', () => {
  assert.equal(buildContext(project({ 'CLAUDE.md': section('next,react'), 'package.json': pkg(['react', 'next']) })), null);
});

test('section without a recorded deps comment (v0.1): silent', () => {
  assert.equal(buildContext(project({ 'CLAUDE.md': section(), 'package.json': pkg(['stripe']) })), null);
});

test('new dependency: names it and asks for a judgement call', () => {
  const ctx = buildContext(project({ 'CLAUDE.md': section('next,react'), 'package.json': pkg(['next', 'react', 'stripe']) }));
  assert.match(ctx, /dependencies added since the skill picks: stripe\./);
  assert.match(ctx, /Only if one of them is a major stack piece/);
});

test('section in AGENTS.md counts too', () => {
  assert.equal(buildContext(project({ 'AGENTS.md': section('next'), 'package.json': pkg(['next']) })), null);
});

test('long lists are capped', () => {
  const many = Array.from({ length: 20 }, (_, i) => `dep${String(i).padStart(2, '0')}`);
  const ctx = buildContext(project({ 'CLAUDE.md': section(''), 'package.json': pkg(many) }));
  assert.match(ctx, /dep14, and 5 more\./);
});
