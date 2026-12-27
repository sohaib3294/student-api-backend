'use strict';

// End-to-end HTTP tests: real Express app on an ephemeral port,
// exercised with fetch — the same checks a QA tester would run in Postman.

const test = require('node:test');
const assert = require('node:assert/strict');
const { createApp } = require('./server');
const { createStore } = require('./logic');

let server;
let base;

test.before(async () => {
  server = createApp(createStore()).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => server.close());

async function call(method, path, body) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, headers: res.headers, json: text ? JSON.parse(text) : null };
}

test('full CRUD flow with correct status codes', async () => {
  const created = await call('POST', '/api/students',
    { name: 'Ali Raza', email: 'ali@example.com', course: 'BS CS', semester: 7, cgpa: 3.4 });
  assert.equal(created.status, 201);
  assert.equal(created.headers.get('location'), '/api/students/1');
  assert.equal(created.json.data.id, 1);

  const fetched = await call('GET', '/api/students/1');
  assert.equal(fetched.status, 200);
  assert.equal(fetched.json.data.name, 'Ali Raza');

  const patched = await call('PATCH', '/api/students/1', { cgpa: 3.6 });
  assert.equal(patched.status, 200);
  assert.equal(patched.json.data.cgpa, 3.6);
  assert.equal(patched.json.data.name, 'Ali Raza'); // untouched fields survive

  const deleted = await call('DELETE', '/api/students/1');
  assert.equal(deleted.status, 204);
  assert.equal((await call('GET', '/api/students/1')).status, 404);
  assert.equal((await call('DELETE', '/api/students/1')).status, 404); // no fake success
});

test('invalid data -> 422 with per-field details, duplicate -> 409', async () => {
  const bad = await call('POST', '/api/students', { name: 'A', email: 'nope', semester: 99 });
  assert.equal(bad.status, 422);
  assert.equal(bad.json.error.code, 'VALIDATION_ERROR');
  assert.ok(bad.json.error.details.length >= 3);

  await call('POST', '/api/students', { name: 'Fatima Noor', email: 'fatima@example.com', course: 'BS SE' });
  const dup = await call('POST', '/api/students', { name: 'Copy Cat', email: 'FATIMA@example.com', course: 'BS SE' });
  assert.equal(dup.status, 409);
  assert.equal(dup.json.error.code, 'CONFLICT');
});

test('bad id -> 400, unknown route -> 404 JSON, stats works', async () => {
  assert.equal((await call('GET', '/api/students/abc')).status, 400);
  const missing = await call('GET', '/api/unknown');
  assert.equal(missing.status, 404);
  assert.equal(missing.json.error.code, 'NOT_FOUND');
  const stats = await call('GET', '/api/stats');
  assert.equal(stats.status, 200);
  assert.equal(typeof stats.json.data.total, 'number');
});

test('malformed JSON -> 400, not a crash', async () => {
  const res = await fetch(`${base}/api/students`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{not json',
  });
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error.code, 'INVALID_JSON');
});
