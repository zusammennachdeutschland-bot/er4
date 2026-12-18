# The deployed deutsch-spielen worker

`deployed-worker.js` is the exact code that is live on `deutsch-spielen.er4-mgr.workers.dev`
(pulled from the Cloudflare API on 2026-12-18, worker version as deployed).

`worker.js` in this folder is an older, smaller copy that does not contain the sync,
live, portal and AI routes the app actually calls. Until the two are reconciled, this
file is the source of truth for what the server really does; do not deploy `worker.js`
over the live worker without porting the missing routes first.
