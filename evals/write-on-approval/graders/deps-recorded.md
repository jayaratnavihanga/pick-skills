---
type: regex
pattern: '<!-- pick-skills deps: [^>]*stripe[^>]*-->'
match: contains
target: {source: file, path: CLAUDE.md}
---
