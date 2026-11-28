#!/usr/bin/env bash
# Fixture: a project whose CLAUDE.md already has the skills section.
set -e
cd "${1:-.}"
printf '# TableTurn\n\n## Skills for this project\nPicked by pick-skills on 2026-11-20 for: Next.js web app.\n\n| When | Use |\n|------|-----|\n| New feature | superpowers:brainstorming |\n\n<!-- pick-skills deps: next,react -->\n' > CLAUDE.md
printf '{ "name": "tableturn", "dependencies": { "next": "16.0.0", "react": "19.2.0" } }\n' > package.json
