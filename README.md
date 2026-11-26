# ER4

Private repo for the ER4 teacher app and its two Cloudflare workers. Source only: no student data, no secrets.

- `app/`: ER4 web app (Vite + React, installable PWA) and the Capacitor Android shell. Build: `cd app && npm ci && VITE_OTA=1 VITE_BUILD_ID=<version> VITE_OTA_BASE=<ota-url> npx vite build`.
- `workers/push/`: schedule, plan and push worker. Needs the secrets ACCESS_CODE_HASH, TOKEN_SECRET, ADMIN_SECRET, VAPID keys and a KV namespace, set with `wrangler secret put`.
- `workers/spielen/`: German games worker (static games plus API). Needs TEACHER_PASSWORD and SESSION_SECRET set with `wrangler secret put`.

Real student names, phone numbers, schedules and codes are never committed. The demo seed in `app/src/App.tsx` uses anonymized labels.
