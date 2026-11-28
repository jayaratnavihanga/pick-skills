import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readDeps, recordedDeps, addedDeps } from './deps.mjs';

function project(files) {
  const dir = mkdtempSync(join(tmpdir(), 'pick-skills-deps-'));
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  return dir;
}

test('package.json: dependencies and devDependencies, sorted and unique', () => {
  const dir = project({ 'package.json': JSON.stringify({ dependencies: { stripe: '1', next: '16' }, devDependencies: { next: '16', vitest: '3' } }) });
  assert.deepEqual(readDeps(dir), ['next', 'stripe', 'vitest']);
});

test('pyproject: PEP 621 array and poetry table, names normalised, python skipped', () => {
  const dir = project({ 'pyproject.toml': [
    '[project]', 'name = "logsift"', 'dependencies = [', '  "typer>=0.12",', '  "Rich_Text[extra]>=13",', ']',
    '[tool.poetry.dependencies]', 'python = "^3.12"', 'FastAPI = "^0.115"',
    '[tool.other]', 'ignored = "x"',
  ].join('\n') });
  assert.deepEqual(readDeps(dir), ['fastapi', 'rich-text', 'typer']);
});

test('requirements.txt: skips comments, options and blank lines', () => {
  const dir = project({ 'requirements.txt': '# deps\nDjango==5.1\n-r base.txt\n\nrequests>=2  # http\n' });
  assert.deepEqual(readDeps(dir), ['django', 'requests']);
});

test('go.mod: single and block requires', () => {
  const dir = project({ 'go.mod': 'module x\n\nrequire github.com/a/one v1.0.0\n\nrequire (\n\tgithub.com/b/two v2.1.0\n\t// comment\n\tgolang.org/x/three v0.1.0 // indirect\n)\n' });
  assert.deepEqual(readDeps(dir), ['github.com/a/one', 'github.com/b/two', 'golang.org/x/three']);
});

test('Cargo.toml: dependencies, dev-dependencies and dotted tables', () => {
  const dir = project({ 'Cargo.toml': '[package]\nname = "x"\n\n[dependencies]\nserde = "1"\ntokio = { version = "1" }\n\n[dev-dependencies]\ninsta = "1"\n\n[dependencies.clap]\nversion = "4"\n' });
  assert.deepEqual(readDeps(dir), ['clap', 'insta', 'serde', 'tokio']);
});

test('no manifests and broken package.json give an empty list', () => {
  assert.deepEqual(readDeps(project({})), []);
  assert.deepEqual(readDeps(project({ 'package.json': '{not json' })), []);
});

test('recorded list from CLAUDE.md, and what was added since', () => {
  assert.equal(recordedDeps('## Skills for this project\nno comment'), null);
  const rec = recordedDeps('x\n<!-- pick-skills deps: next, react,stripe -->\n');
  assert.deepEqual(rec, ['next', 'react', 'stripe']);
  assert.deepEqual(recordedDeps('<!-- pick-skills deps: -->'), []);
  assert.deepEqual(addedDeps(['next', 'react', 'stripe', 'zod'], rec), ['zod']);
});
