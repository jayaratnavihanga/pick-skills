#!/usr/bin/env node
// Dependency names from a project's manifests, so pick-skills can notice stack changes.
// Usage: node deps.mjs [dir]   -> prints a sorted, comma-separated list
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

function read(dir, name) {
  try {
    return readFileSync(join(dir, name), 'utf8');
  } catch {
    return '';
  }
}

// PEP 503 normalisation, so "Typer_CLI" and "typer-cli" match.
const pyName = (s) => (s.match(/^\s*([A-Za-z0-9][A-Za-z0-9._-]*)/)?.[1] || '').toLowerCase().replace(/[._]+/g, '-');

// Lines of a TOML table ([name] up to the next [header]).
function tomlTable(text, name) {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex((l) => l.trim() === `[${name}]`);
  if (start < 0) return [];
  const out = [];
  for (const l of lines.slice(start + 1)) {
    if (/^\s*\[/.test(l)) break;
    out.push(l);
  }
  return out;
}

const tomlKeys = (lines) => lines.map((l) => l.match(/^\s*([A-Za-z0-9_.-]+)\s*=/)?.[1]).filter(Boolean);

function fromPackageJson(text) {
  if (!text) return [];
  try {
    const j = JSON.parse(text);
    return [...Object.keys(j.dependencies || {}), ...Object.keys(j.devDependencies || {})];
  } catch {
    return [];
  }
}

// Quoted strings of `dependencies = [...]`, reading until the first `]` outside quotes
// (so extras like "uvicorn[standard]" don't end the array early).
function pep621Array(project) {
  const at = project.search(/^\s*dependencies\s*=\s*\[/m);
  if (at < 0) return [];
  const names = [];
  let quote = null;
  let buf = '';
  for (const ch of project.slice(project.indexOf('[', at) + 1)) {
    if (quote) {
      if (ch === quote) {
        names.push(pyName(buf));
        buf = '';
        quote = null;
      } else buf += ch;
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === ']') break;
  }
  return names;
}

function fromPyproject(text) {
  if (!text) return [];
  const pep621 = pep621Array(tomlTable(text, 'project').join('\n'));
  const poetry = tomlKeys(tomlTable(text, 'tool.poetry.dependencies')).map(pyName).filter((n) => n !== 'python');
  return [...pep621, ...poetry];
}

function fromRequirements(text) {
  return text.split(/\r?\n/).map((l) => l.replace(/#.*/, '').trim()).filter((l) => l && !l.startsWith('-')).map(pyName);
}

function fromGoMod(text) {
  const names = [];
  for (const m of text.matchAll(/^require\s+(\S+)\s+v/gm)) names.push(m[1]);
  for (const block of text.matchAll(/^require\s*\(([\s\S]*?)\)/gm)) {
    for (const line of block[1].split(/\r?\n/)) {
      const name = line.trim().split(/\s+/)[0];
      if (name && !name.startsWith('//')) names.push(name);
    }
  }
  return names;
}

function fromCargo(text) {
  if (!text) return [];
  const keys = [...tomlKeys(tomlTable(text, 'dependencies')), ...tomlKeys(tomlTable(text, 'dev-dependencies'))];
  const tables = [...text.matchAll(/^\[(?:dev-)?dependencies\.([A-Za-z0-9_-]+)\]/gm)].map((m) => m[1]);
  return [...keys, ...tables];
}

export function readDeps(dir) {
  const all = [
    ...fromPackageJson(read(dir, 'package.json')),
    ...fromPyproject(read(dir, 'pyproject.toml')),
    ...fromRequirements(read(dir, 'requirements.txt')),
    ...fromGoMod(read(dir, 'go.mod')),
    ...fromCargo(read(dir, 'Cargo.toml')),
  ];
  return [...new Set(all.filter(Boolean))].sort();
}

// The list pick-skills recorded in CLAUDE.md, or null when there is none.
export function recordedDeps(text) {
  const m = text.match(/<!--\s*pick-skills deps:\s*([^>]*?)\s*-->/);
  if (!m) return null;
  return m[1].split(',').map((s) => s.trim()).filter(Boolean);
}

export const addedDeps = (current, recorded) => current.filter((d) => !recorded.includes(d));

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(readDeps(process.argv[2] || process.cwd()).join(','));
}
