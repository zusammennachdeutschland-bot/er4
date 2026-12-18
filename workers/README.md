# Workers — read before deploying

This folder does **not** contain every backend the app talks to, and the two
workers here may be older than what is currently deployed. Deploying a worker
from this repo as-is can break live features. Before any `wrangler deploy`,
diff against the deployed version (Cloudflare dashboard / `wrangler` download)
and bring the missing code into this repo first.

## Known gaps (review 2026-12-18)

- **Sync backend missing**: the app calls `/api/sync` and `/api/sync/auth` on
  the spielen base URL (`app/src/sync.ts`), but `workers/spielen/worker.js`
  here only has teacher login and the games API — no sync routes.
- **Portal worker missing**: `app/src/portal.tsx` talks to
  `er4-portal.er4-mgr.workers.dev`; its code is not in this repo.
- **Race/board worker missing**: `app/src/ibada.tsx` talks to
  `er4-race.er4-mgr.workers.dev`; its code is not in this repo.
- **Push worker drift**: the app calls `/plan`, `/auth/google` and `/me/data`
  on `er4-push.er4-mgr.workers.dev` (`app/src/App.tsx`), but
  `workers/push/worker.js` here has none of those routes. The deployed push
  worker is ahead of this copy.

The real source for the missing/drifted workers has to come from the deployed
Cloudflare workers. Once recovered, commit them here so this repo is the single
source of truth, and only then deploy from the repo.

## Deploy order notes

- `workers/push`: Zoom linking now requires a one-time code issued to the
  signed-in owner (`POST /zoom/link-code`, then `/zoom/start?code=...`), and
  `/push-ack` requires the signed `ack` value embedded in each push payload.
  Ship the app build with the matching changes (Zoom link button, service
  worker ack) together with the worker; acks from old notifications will be
  rejected, which only affects the delivery indicator.
- `workers/spielen`: result scoring is recomputed server-side from stored
  game content and ignores client `ok` flags. The student bundle must include
  the matching `runtime.tsx` answer format (true/false and missing-letter
  items) before/with this worker, otherwise those items score as wrong.

## Cleanup plan (built/duplicate files)

Not done in the 2026-12-18 fix batch because it needs deletions and a build
pipeline change; do it as its own change:

- `app/public/course/app.js` (~6.5 MB built bundle in git): build the course
  in CI instead of committing the bundle.
- `workers/spielen/public/app.js` (minified student bundle): build from
  `app/src/games` in CI and deploy the artifact, or keep it but document the
  exact build command next to it.
- Adhan audio duplicated in `app/public/adhan/` and
  `android/.../res/raw/` (~7 MB): keep one copy and copy at build time.
- `logo.png` duplicated in `app/src/` and `app/public/`; `quran.json`
  (~1.4 MB) inside `app/src/` inflates the JS bundle — move to `public/` and
  load lazily.
- `workers/push/worker.js` is a bundled build artifact (esbuild output with a
  source-map comment); commit its TypeScript source and build in CI.

`.gitignore` already ignores future `*.js.map` files; the tracked bundles
above stay until the cleanup change removes them.
