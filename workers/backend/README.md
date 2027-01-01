# Backend (new, clean) — not deployed

Built 2027-01-01 at the owner's request for the new program, as a separate
service. It does **not** replace or touch the live workers (spielen, push,
sync, portal, race) and nothing here is deployed.

One Cloudflare Worker + D1 (`schema.sql`):

- `GET /health`
- Teacher auth: `POST /auth/register` (closed unless the `SETUP_CODE` secret
  is set; passwords stored as PBKDF2 hashes), `POST /auth/login`.
  Tokens are HMAC-signed with the `AUTH_SECRET` secret. No secret is in code —
  this repo is public.
- Records, owner-scoped, for `students`, `groups`, `schedule`, `attendance`,
  `fees`, `expenses`, `lessons`, `homework`, `results`, `settings`: `GET /api/<collection>`,
  `PUT /api/<collection>/<id>` with `{ data, student_id?, updated_at? }`,
  `DELETE /api/<collection>/<id>` (soft delete).
- Sync: `GET /api/sync?since=<ms>` returns changes (including deletions);
  `POST /api/sync` with `{ changes: [...] }` applies last-write-wins per
  record and reports conflicts where the server copy is newer.
- Student portal: teacher `POST /api/students/<id>/portal-code` returns a
  one-time-shown code (only its hash is stored; regenerating revokes the old
  one). Student `POST /portal/login` with the code, then `GET /portal/me`
  returns only that student's homework, results, attendance and lessons.

## Before deploying (owner decision)

1. Create a **new** D1 database; never point this at a live database.
2. Put its id in `wrangler.toml`, apply `schema.sql`.
3. `wrangler secret put AUTH_SECRET`, and `SETUP_CODE` only while registering.
4. Deploy under a new worker name and test with throwaway data first.
5. Canonical data shape is defined in `DATA-SHAPE.md` (owner-approved route:
   built and dummy-tested without waiting on anyone else). `data` stays JSON
   so extra fields never need migrations.

## Dummy-data trial (no deploy)
`node --test workers/backend.test.mjs` runs the whole flow in memory with
throwaway data: teacher register/login, every collection, sync conflicts and
deletions, second-teacher isolation, portal-code revocation and student
isolation. `seed-dummy.mjs` does the same against a running local/dev worker
(`BASE_URL`, `SETUP_CODE` env vars) and prints a summary; it refuses any
non-localhost URL unless `ALLOW_REMOTE_DUMMY=1` is set explicitly.

Tests: `node --test workers/backend.test.mjs`
