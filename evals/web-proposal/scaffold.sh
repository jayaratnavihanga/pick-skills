#!/usr/bin/env bash
# Fixture: a Next.js + Supabase + Stripe web app.
set -e
cd "${1:-.}"
cat > README.md <<"EOF"
# TableTurn

Restaurant waitlist and table-booking web app. Diners join a waitlist from their phone; hosts see a live floor plan and text guests when a table is ready.

- Next.js 16 (App Router), React 19, TypeScript, Tailwind
- Supabase: auth (hosts sign in), Postgres with row-level security per restaurant, realtime for the floor plan
- Stripe for a deposit on large-party bookings
- Deploy on Vercel
EOF
cat > package.json <<"EOF"
{ "name": "tableturn", "private": true,
  "dependencies": { "next": "16.0.0", "react": "19.2.0", "@supabase/supabase-js": "2.80.0", "stripe": "19.1.0" },
  "devDependencies": { "typescript": "5.9.3", "tailwindcss": "4.1.0" } }
EOF
