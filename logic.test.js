'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createStore, validateStudent } = require('./logic');

const valid = { name: 'Ali Raza', email: 'ali@example.com', course: 'BS Computer Science' };

test('create trims, lowercases email and applies defaults', () => {
  const store = createStore();
  const { student } = store.create({ ...valid, name: '  Ali   Raza ', email: 'ALI@Example.com' });
  assert.equal(student.name, 'Ali Raza');
  assert.equal(student.email, 'ali@example.com');
  assert.equal(student.semester, 1);
  assert.equal(student.status, 'active');
  assert.equal(student.id, 1);
});

test('validation reports every bad field at once', () => {
  const { errors } = validateStudent({ name: 'A', email: 'not-an-email', course: '', semester: 9, cgpa: 4.5, status: 'x' });
  assert.deepEqual(errors.map((e) => e.field).sort(),
    ['cgpa', 'course', 'email', 'name', 'semester', 'status']);
});

test('missing required fields are rejected', () => {
  const store = createStore();
  const { errors } = store.create({ name: 'Ali Raza' });
  assert.deepEqual(errors.map((e) => e.field), ['email', 'course']);
});

test('duplicate email and rollNo conflict (case-insensitive)', () => {
  const store = createStore([{ ...valid, rollNo: 'CS-101' }]);
  assert.equal(store.create({ ...valid, name: 'Other', email: 'ALI@example.com' }).conflict.field, 'email');
  assert.equal(store.create({ ...valid, name: 'Other', email: 'other@example.com', rollNo: 'cs-101' }).conflict.field, 'rollNo');
});

test('mass assignment cannot overwrite id or inject fields', () => {
  const store = createStore();
  const { student } = store.create({ ...valid, id: 999, isAdmin: true });
  assert.equal(student.id, 1);
  assert.equal('isAdmin' in student, false);
  const updated = store.update(1, { id: 555, name: 'Ali Raza Khan' });
  assert.equal(updated.student.id, 1);
  assert.equal(updated.student.name, 'Ali Raza Khan');
});

test('partial update validates only provided fields, empty patch rejected', () => {
  const store = createStore([valid]);
  assert.equal(store.update(1, { cgpa: 3.9 }).student.cgpa, 3.9);
  assert.ok(store.update(1, {}).errors);
  assert.ok(store.update(1, { semester: 0 }).errors);
  assert.equal(store.update(99, { cgpa: 3 }).notFound, true);
});

test('full update requires name, email and course', () => {
  const store = createStore([valid]);
  const { errors } = store.update(1, { name: 'Only Name' }, { partial: false });
  assert.deepEqual(errors.map((e) => e.field), ['email', 'course']);
});

test('list supports search, course/status filters, sort and pagination', () => {
  const store = createStore([
    { name: 'Zain Ahmed', email: 'zain@example.com', course: 'BS CS', cgpa: 3.1 },
    { name: 'Ayesha Khan', email: 'ayesha@example.com', course: 'BS SE', cgpa: 3.9 },
    { name: 'Bilal Aslam', email: 'bilal@example.com', course: 'BS CS', cgpa: 3.5, status: 'graduated' },
  ]);
  assert.equal(store.list({ search: 'ayesha' }).data.length, 1);
  assert.equal(store.list({ course: 'bs cs' }).data.length, 2);
  assert.equal(store.list({ status: 'graduated' }).data[0].name, 'Bilal Aslam');
  assert.equal(store.list({ sort: 'cgpa' }).data[0].name, 'Ayesha Khan');
  const page2 = store.list({ sort: 'name', page: 2, limit: 2 });
  assert.equal(page2.data.length, 1);
  assert.deepEqual(page2.pagination, { page: 2, limit: 2, total: 3, totalPages: 2 });
  assert.equal(store.list({ page: 99, limit: 2 }).pagination.page, 2); // clamped
});

test('remove returns false for a missing student', () => {
  const store = createStore([valid]);
  assert.equal(store.remove(99), false);
  assert.equal(store.remove(1), true);
  assert.equal(store.get(1), null);
});

test('stats counts by status/course and averages CGPA', () => {
  const store = createStore([
    { ...valid, cgpa: 3.0 },
    { name: 'Fatima Noor', email: 'fatima@example.com', course: 'BS SE', cgpa: 4.0, status: 'graduated' },
    { name: 'Usman Tariq', email: 'usman@example.com', course: 'BS Computer Science' },
  ]);
  const stats = store.stats();
  assert.equal(stats.total, 3);
  assert.equal(stats.byStatus.active, 2);
  assert.equal(stats.byStatus.graduated, 1);
  assert.equal(stats.byCourse['BS Computer Science'], 2);
  assert.equal(stats.averageCgpa, 3.5);
});
