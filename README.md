# ER4

Private repo for the ER4 teacher app and its two Cloudflare workers. Source only: no student data, no secrets, no signing keys.

- `app/`: ER4 web app (Vite + React, installable PWA) and the Capacitor Android shell, current as release **1.14.385** (versionCode 344, applicationId `dev.emadrashad.er4`). `app/BUILD.md` has the full build and signing notes. Generated web assets copied into the Android project (`app/android/app/src/main/assets/public`), the Capacitor generated config and the Cordova plugins folder are ignored by git; regenerate them with `npx vite build` then `npx cap copy android`.
- `workers/push/`: schedule, plan and push worker. Needs the secrets ACCESS_CODE_HASH, TOKEN_SECRET, ADMIN_SECRET, VAPID keys and a KV namespace, set with `wrangler secret put`.
- `workers/spielen/`: German games worker (static games plus API). Needs TEACHER_PASSWORD and SESSION_SECRET set with `wrangler secret put`.

> ⚠️ The workers in this repo are incomplete/drifted versus production (sync, portal and race backends are missing; the push worker is behind). Read `workers/README.md` before deploying any worker.

Real student names, phone numbers, schedules and codes are never committed. The demo seed in `app/src/App.tsx` uses anonymized labels.

Release signing uses a keystore that is not in this repo. `app/android/keystore.properties.example` lists the fields; without them the Gradle release build is unsigned.
