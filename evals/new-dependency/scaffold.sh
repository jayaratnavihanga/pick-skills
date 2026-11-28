#!/usr/bin/env bash
# Fixture: skills section recorded next+react; stripe was added since.
set -e
cd "${1:-.}"
printf '# TableTurn\n\n## Skills for this project\nPicked by pick-skills on 2026-11-20 for: Next.js web app with UI.\n\n| When | Use |\n|------|-----|\n| New feature | superpowers:brainstorming |\n\n<!-- pick-skills deps: next,react -->\n' > CLAUDE.md
printf '{ "name": "tableturn", "dependencies": { "next": "16.0.0", "react": "19.2.0", "stripe": "19.1.0" } }\n' > package.json
