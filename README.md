# Student API Backend

A REST API for managing students — Node.js + Express. Built as a backend
practice project with the same checks a QA tester would run against it:
validation, duplicate protection, correct status codes and automated tests.

## Features

- **Full CRUD** — create, read, full update (`PUT`), partial update (`PATCH`), delete
- **Validation with per-field errors** — name/course length, email format,
  semester 1–8, CGPA 0–4, status enum; every bad field is reported at once
- **Duplicate protection** — email and roll number must be unique
  (case-insensitive), conflicts return `409`
- **No mass assignment** — clients can only write whitelisted fields;
  sending `id` or extra fields in the body changes nothing
- **Search, filter, sort, pagination** — `?search=&course=&status=&sort=&page=&limit=`
- **Stats endpoint** — totals by status/course and average CGPA
- **Consistent JSON** — `{ data }` on success,
  `{ error: { code, message, details? } }` on failure; invalid JSON,
  oversized bodies, bad ids and unknown routes all get clean JSON errors
- **Seed data** — 3 sample students so the API returns something immediately
- **14 automated tests** — pure-logic unit tests plus end-to-end HTTP tests

## Tech Stack

| Layer | Choice |
| --- | --- |
| Runtime | Node.js 18+ |
| Framework | Express 4 |
| Storage | In-memory store (`logic.js`) — swap for MongoDB later |
| Tests | Built-in `node:test` + `fetch`, no test dependencies |

## How to Run

```bash
npm install
npm start          # http://localhost:3000  (PORT env var to change)
npm test           # 14 tests: logic.test.js + api.test.js
```

## API Reference

| Method | Route | Description |
| --- | --- | --- |
| GET | `/` | API info and endpoint list |
| GET | `/api/students` | List — supports `search`, `course`, `status`, `sort` (`name`/`newest`/`cgpa`/`semester`), `page`, `limit` (max 100) |
| GET | `/api/students/:id` | One student (`400` bad id, `404` not found) |
| POST | `/api/students` | Create → `201` + `Location` header |
| PUT | `/api/students/:id` | Full update (name, email, course required) |
| PATCH | `/api/students/:id` | Partial update (at least one field) |
| DELETE | `/api/students/:id` | Delete → `204`; deleting again → `404` |
| GET | `/api/stats` | Totals by status/course, average CGPA |

### Student fields

| Field | Rules |
| --- | --- |
| `name` | required, 2–60 characters |
| `email` | required, valid email, unique |
| `course` | required, 2–60 characters |
| `rollNo` | optional, 2–20 letters/digits/dashes, unique |
| `semester` | optional, integer 1–8 (default 1) |
| `cgpa` | optional, number 0–4 |
| `status` | optional, `active` / `graduated` / `suspended` (default `active`) |

### Example

```bash
curl -X POST http://localhost:3000/api/students \
  -H "Content-Type: application/json" \
  -d '{"name":"Ali Raza","email":"ali@example.com","course":"BS CS","semester":7,"cgpa":3.4}'

curl "http://localhost:3000/api/students?search=ali&sort=cgpa&page=1&limit=10"
```

Error example (`422`):

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "student data is invalid",
    "details": [
      { "field": "email", "message": "email must be a valid email address" },
      { "field": "semester", "message": "semester must be an integer between 1 and 8" }
    ]
  }
}
```

## Project Structure

```
server.js       Express app — routes, status codes, error handling
logic.js        Pure store + validation (no HTTP), seed data
logic.test.js   10 unit tests for validation/store rules
api.test.js     4 end-to-end HTTP tests (real server + fetch)
package.json
```

## Concepts Learned

- REST conventions: `201` + `Location` on create, `204` on delete,
  `400` vs `404` vs `409` vs `422` — and why each fits
- Separating business logic from the HTTP layer so rules are unit-testable
  without starting a server
- Whitelisting writable fields to prevent mass-assignment bugs
  (the first version used `Object.assign(student, req.body)`, which let a
  client overwrite a student's `id`)
- Why "delete always says success" is a bug: the second delete must be `404`
- Pagination clamping and defensive parsing of query parameters
- Testing an API the way a QA engineer would: happy path, invalid data,
  duplicates, malformed JSON, unknown routes

## Notes

Data lives in memory and resets on restart — intentional for a practice
project. The store interface in `logic.js` is the seam where MongoDB
(Mongoose) would plug in for a MERN version.
