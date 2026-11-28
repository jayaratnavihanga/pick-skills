# Core catalog

The curated picks. Each install command is copied from that repo's own README (checked 2026-11-28). For anything not listed here, search `index.md`.

Fields: **Jobs** the jobs this pack can fill (job list in SKILL.md). **Gives** what you get. **Pick when** the project signal that earns it a place. **Skip when** the signal that rules it out.

**Order is preference.** When two entries can fill the same job, the one listed first wins (SKILL.md, tie-break rule 4).

## Engineering workflow

### obra/superpowers
- Jobs: clarify, plan, implement, debug, review, verify
- Gives: `brainstorming`, `writing-plans`, `test-driven-development`, `systematic-debugging`, `requesting-code-review`, `verification-before-completion`.
- Pick when: any project where code gets written over more than one session.
- Skip when: a throwaway script or a one-session spike.
- Install: `/plugin install superpowers@claude-plugins-official`

### addyosmani/agent-skills
- Jobs: clarify, plan, implement, debug, review, security, performance
- Gives: `spec-driven-development`, `incremental-implementation`, `code-review-and-quality`, `security-and-hardening`, `performance-optimization`, `api-and-interface-design`, `shipping-and-launch`.
- Pick when: the app will ship to real users (auth, data, deploys).
- Skip when: a prototype, a learning project or a local-only tool.
- Install: `npx skills add addyosmani/agent-skills` (or `/plugin marketplace add addyosmani/agent-skills` then `/plugin install agent-skills@addy-agent-skills`)

### mattpocock/skills
- Jobs: clarify, plan, implement, debug, domain-model, architecture
- Gives: `grill-me`, `to-spec`, `tdd`, `diagnosing-bugs`, `domain-modeling`, `improve-codebase-architecture`.
- Pick when: TypeScript projects, or when the domain needs naming and modeling (business rules, many entities).
- Skip when: no TypeScript and no real domain model (a static site, a small script).
- Install: `claude plugin install mattpocock-skills@claude-plugins-official`

### anthropics/skills
- Jobs: documents
- Gives: `docx`, `pdf`, `xlsx`, `pptx` (plugin `document-skills`); `skill-creator` (plugin `example-skills`).
- Pick when: the app makes or reads office documents or PDFs, or the project is itself a skill or plugin.
- Skip when: none of those.
- Install: `/plugin marketplace add anthropics/skills` then `/plugin install document-skills@anthropic-agent-skills` (for `skill-creator`: `/plugin install example-skills@anthropic-agent-skills`)

## Coding style

### multica-ai/andrej-karpathy-skills
- Jobs: coding-style
- Gives: `karpathy-guidelines`: think before coding, simplest solution, surgical changes, verifiable goals.
- Pick when: any project with code.
- Skip when: no code (docs or content only).
- Install: `/plugin marketplace add forrestchang/andrej-karpathy-skills` then `/plugin install andrej-karpathy-skills@karpathy-skills`

### DietrichGebert/ponytail
- Jobs: coding-style
- Gives: `ponytail`: smallest complete change, reuse before writing, no speculative abstractions.
- Pick when: any project with code, especially solo or fast-moving ones.
- Skip when: no code.
- Install: `/plugin marketplace add DietrichGebert/ponytail` then `/plugin install ponytail@ponytail`

## Design & UI (only when the project has a UI)

### nextlevelbuilder/ui-ux-pro-max-skill
- Jobs: ui-design
- Gives: `ui-ux-pro-max`: searchable styles, palettes, font pairings and UX rules for web, mobile and desktop.
- Pick when: any project with screens people use.
- Skip when: no UI (CLI, library, API, backend job).
- Install: `/plugin marketplace add nextlevelbuilder/ui-ux-pro-max-skill` then `/plugin install ui-ux-pro-max@ui-ux-pro-max-skill`

### Leonxlnx/taste-skill
- Jobs: ui-art-direction
- Gives: `design-taste-frontend`: art direction for websites and landing pages that don't look AI-made.
- Pick when: a website, landing page or marketing page.
- Skip when: no UI, or a pure internal admin tool.
- Install: `npx skills add https://github.com/Leonxlnx/taste-skill --skill "design-taste-frontend"` (or `/plugin marketplace add Leonxlnx/taste-skill` then `/plugin install taste-skill@taste-skill`)

### pbakaus/impeccable
- Jobs: ui-polish
- Gives: `impeccable`: commands to polish, critique and audit UI, plus a detector for AI-slop patterns.
- Pick when: a UI project that will be polished and reviewed before launch.
- Skip when: no UI.
- Install: `npx impeccable install` (run from the project root, then `/impeccable init`)

## Docs, diagrams and codebase understanding

### tt-a1i/archify
- Jobs: diagrams
- Gives: `archify`, `archify-pr`: architecture, workflow, sequence and data-flow diagrams, plus a PR companion for diagrams on big diffs.
- Pick when: several services or moving parts, or a team that reviews PRs.
- Skip when: a single small app with one moving part.
- Install: `npx -y skills@latest add https://archify.si --skill archify --skill archify-pr --agent claude-code --global --copy --yes`

### Graphify-Labs/graphify
- Jobs: codebase-map
- Gives: `graphify`: turns a codebase, docs and schemas into a knowledge graph the agent can query.
- Pick when: joining or extending an existing, larger codebase.
- Skip when: a new, near-empty project (nothing to graph yet).
- Install: `uv tool install graphifyy` then `graphify install` (needs Python 3.11+)

## Tokens and cost (optional, never a default)

### JuliusBrussee/caveman
- Jobs: cost
- Gives: `caveman`: terse replies that cut output tokens; same technical content.
- Pick when: the user says cost or long replies bother them.
- Skip when: the user didn't ask; it changes how every reply reads.
- Install: `/plugin marketplace add JuliusBrussee/caveman` then `/plugin install caveman@caveman`

## Frameworks and platforms (only on a stack match)

### supabase/agent-skills
- Jobs: stack:supabase
- Gives: `supabase`, `supabase-postgres-best-practices`.
- Pick when: the project uses Supabase (auth, Postgres, storage, RLS).
- Install: `npx skills add supabase/agent-skills` (or `claude plugin marketplace add supabase/agent-skills` then `claude plugin install supabase@supabase-agent-skills`)

### vercel-labs/agent-skills
- Jobs: stack:react, stack:nextjs, stack:vercel
- Gives: `react-best-practices`, `web-design-guidelines`, `composition-patterns`, `deploy-to-vercel`.
- Pick when: React or Next.js, or deploying to Vercel.
- Install: `npx skills add vercel-labs/agent-skills`

### cloudflare/skills
- Jobs: stack:cloudflare
- Pick when: Cloudflare Workers, Pages, D1, R2 or Durable Objects.
- Install: `/plugin marketplace add cloudflare/skills` then `/plugin install cloudflare@cloudflare`

### expo/skills
- Jobs: stack:expo, stack:react-native
- Pick when: an Expo or React Native app.
- Install: `claude plugin install expo@claude-plugins-official`

### stripe/ai
- Jobs: stack:stripe
- Pick when: the app takes payments or subscriptions with Stripe.
- Install: `claude plugin install stripe@claude-plugins-official`

## Testing and security

### microsoft/playwright-cli
- Jobs: browser-tests
- Pick when: a web app that needs end-to-end or browser tests.
- Install: `npm install -g @playwright/cli@latest` then `playwright-cli install --skills`

### trailofbits/skills
- Jobs: security-audit
- Pick when: security-sensitive code (auth flows, crypto, payments, smart contracts) or a security audit.
- Install: `/plugin marketplace add trailofbits/skills` then `/plugin menu` to choose plugins
