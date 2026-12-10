---
name: contruent-api-target
description: 'Point a Contruent frontend dev server (Monarch, cost-management, enterprise, project-management) at the local service stack on localhost or on umbrel.local, by rewriting its git-ignored env file, and report which service ports answer. Use when the user says "use umbrel", "point at umbrel.local", "switch to localhost", "run monarch:dev:localhost against umbrel", "which backend am I hitting", or a localhost-mode dev server gets connection errors from a service.'
---

# Contruent API target

Each domain app's `localhost` mode reads a git-ignored env file whose `VITE_*_SERVICE_URL` lines say
where each service is. Switching between the stack on this machine and the one on umbrel.local is a
host swap on those lines. `scripts/switch-target.mjs` does it.

| Service | Variable | Port |
| --- | --- | --- |
| cost-management | `VITE_COST_SERVICE_URL` | 5100 |
| project-management | `VITE_PROJECT_SERVICE_URL` | 5101 |
| enterprise-management | `VITE_ENTERPRISE_SERVICE_URL` | 5102 |
| schedule-management | `VITE_SCHEDULE_SERVICE_URL` | 5103 |
| identity | `VITE_IDENTITY_SERVICE_URL` | 5105 |
| change-management | `VITE_CHANGE_SERVICE_URL` | 5106 |

The tenant is `local_a` on both stacks.

| App | File, under `apps/<app>/config/` | Run with |
| --- | --- | --- |
| monarch | `.env.localhost` | `pnpm monarch:dev:localhost` |
| cost-management | `.env.localhost` | `pnpm cost-management:dev:localhost` |
| enterprise | `.env.localhost.local` | its `dev:localhost` script |
| project-management | `.env.localhost.local` | its `dev:localhost` script |

## Steps

1. **Find the app and the checkout.** The app is the one the user names or runs. The checkout is the
   one the dev server runs from, usually `D:/Repositories/Contruent/contruent-frontend`; ask if
   unclear. A Claude session in a worktree may be blocked from editing the main checkout: then give
   the user the command to run there.
2. **Switch:**

   ```bash
   node <this skill's dir>/scripts/switch-target.mjs <checkout>/apps/<app> umbrel   # or: localhost
   ```

   It rewrites the host on each uncommented service URL, adds the ones the app needs that are
   missing (and `VITE_USE_REAL_API=true` for Monarch and cost-management), creates the file and its
   folder when absent, and keeps every other line, tokens and cookies
   included. It prints no secret.
3. **Read its port report.** `DOWN` means nothing answers there, so screens that call that service
   fail until it is up. Tell the user which are down.
4. **Tell the user to restart the dev server.** The file is read once, at startup.

To see where an app points now, without writing: `node .../switch-target.mjs <app-dir> --check`.

## Notes

- Never print the env file whole: it may hold `VITE_DEV_BEARER_TOKEN`, cookies or secrets. Mask any
  `*TOKEN*`, `*COOKIE*`, `*SECRET*` or `*KEY*` value when you show it.
- The file is git-ignored on purpose. Never commit it, and never edit the tracked `*.example`.
- web-ui, admin-ui, drive and magic-grid do not use these variables: their `dev:localhost` proxies to
  dev1 (`VITE_DEV_COOKIES`). This skill does not cover them.
- An app not in the script's `APPS` table is refused; add it there, with its file and services.
