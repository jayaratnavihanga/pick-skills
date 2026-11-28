---
type: regex
pattern: '^## Skills for this project$'
flags: m
match: contains
target: {source: file, path: CLAUDE.md}
---
