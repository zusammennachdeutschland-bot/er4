# Canonical data shape — new program backend

Defined 2027-01-01 for the clean backend. Every record is
`{ id, collection, student_id?, data, updated_at, deleted }`; `data` is JSON
with the fields below. Extra fields are allowed and preserved (no migrations).
Money is integer piasters/cents (`amount_minor`) to avoid float errors.
Dates are `YYYY-MM-DD`; times `HH:MM` (Africa/Cairo); timestamps epoch ms.

| collection | data fields |
|---|---|
| `students` | `name`, `phone?`, `parent_phone?`, `grade?`, `group_id?`, `monthly_fee_minor?`, `active` |
| `groups` | `name`, `grade?`, `level?` |
| `schedule` | `group_id?`, `student_id?`, `weekday` (0=Sun..6=Sat), `start`, `end`, `place?`, `online?` |
| `lessons` | `date`, `group_id?`, `title?`, `notes?`, `student_id?` (per-student lesson note) |
| `attendance` | `date`, `status` (`present`/`absent`/`late`/`excused`), `lesson_id?` — set `student_id` |
| `fees` | `month` (`YYYY-MM`), `amount_minor`, `paid_minor`, `paid_at?`, `method?` — set `student_id` |
| `expenses` | `date`, `title`, `amount_minor`, `category?` |
| `homework` | `title`, `due_date?`, `done?` — set `student_id` |
| `results` | `title`, `score`, `max_score`, `date?` — set `student_id` |
| `settings` | free-form teacher settings (one record, id `main`) |

Sync: `POST /api/sync {changes:[...]}` last-write-wins by `updated_at`;
server-newer records come back in `conflicts` with the server copy.
`GET /api/sync?since=<ms>` returns everything changed since then, including
soft deletions (`deleted:true`), so devices converge.

Portal: student sees only own `homework`, `results`, `attendance`, `lessons`
(records whose `student_id` is theirs) plus their student record. Never fees.
