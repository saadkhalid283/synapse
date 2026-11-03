# SYNAPSE

A habit tracker shaped like a brain. Every habit is a neuron: doing it fires a signal through a 3D neural network, consistent habits grow thick, gold "hardwired" pathways, and neglected ones fade.

**Live:** https://synapse-pi-eight.vercel.app

## Features
- **Momentum, not streaks.** A missed day dents a habit's momentum instead of resetting it; "never miss twice" alerts catch the second miss.
- **Flick to fire.** Throw a habit's neuron orb into the 3D brain, or swipe a row. Undo for five seconds after every fire.
- **Regions, levels, Echo.** Life areas level up through six stages; Echo races you against your best 30 days.
- **Quick-fire, slots and chains.** Morning, day and night stacks; chained habits light up the next one.
- **Goals, focus timer, weekly neural scan, timeline replay, achievements, share poster.**
- **Offline-first sync** to Supabase with passwordless email sign-in; works fully offline as an installable PWA.

## Stack
React 19, TypeScript, Vite, three.js with React Three Fiber, Motion, Zustand, Supabase.

## Develop
```bash
npm install
npm run dev     # http://localhost:5199
npm test        # engine tests
npm run build
```

Sync needs a `.env.local`:
```
VITE_SUPABASE_URL=https://<project>.supabase.co
VITE_SUPABASE_ANON_KEY=<publishable key>
```
The `brains` table holds one JSON row per user, protected by row-level security so each account can only read and write its own row.
