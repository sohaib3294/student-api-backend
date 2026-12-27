'use strict';

// Pure business logic for the Student API. No Express, no HTTP here,
// so every rule can be unit-tested with plain Node (see logic.test.js).

const STATUSES = ['active', 'graduated', 'suspended'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// Only these fields may ever be written by a client. Anything else
// (id, createdAt, isAdmin, ...) is dropped — no mass assignment.
const WRITABLE = ['name', 'email', 'course', 'rollNo', 'semester', 'cgpa', 'status'];

function cleanString(value) {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value;
}

function pickWritable(input) {
  const out = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) return out;
  for (const field of WRITABLE) {
    if (Object.prototype.hasOwnProperty.call(input, field)) out[field] = cleanString(input[field]);
  }
  if (typeof out.email === 'string') out.email = out.email.toLowerCase();
  if (typeof out.rollNo === 'string') out.rollNo = out.rollNo.toUpperCase();
  if (typeof out.status === 'string') out.status = out.status.toLowerCase();
  return out;
}

// Returns { value, errors } — errors is a list of { field, message }.
function validateStudent(input, { partial = false } = {}) {
  const value = pickWritable(input);
  const errors = [];
  const has = (f) => Object.prototype.hasOwnProperty.call(value, f);

  for (const field of ['name', 'email', 'course']) {
    if (!partial && !has(field)) errors.push({ field, message: `${field} is required` });
  }
  if (has('name') && (typeof value.name !== 'string' || value.name.length < 2 || value.name.length > 60)) {
    errors.push({ field: 'name', message: 'name must be 2-60 characters' });
  }
  if (has('email') && (typeof value.email !== 'string' || !EMAIL_RE.test(value.email))) {
    errors.push({ field: 'email', message: 'email must be a valid email address' });
  }
  if (has('course') && (typeof value.course !== 'string' || value.course.length < 2 || value.course.length > 60)) {
    errors.push({ field: 'course', message: 'course must be 2-60 characters' });
  }
  if (has('rollNo') && value.rollNo !== '' &&
      (typeof value.rollNo !== 'string' || !/^[A-Z0-9-]{2,20}$/.test(value.rollNo))) {
    errors.push({ field: 'rollNo', message: 'rollNo must be 2-20 letters, digits or dashes' });
  }
  if (has('semester') &&
      (!Number.isInteger(value.semester) || value.semester < 1 || value.semester > 8)) {
    errors.push({ field: 'semester', message: 'semester must be an integer between 1 and 8' });
  }
  if (has('cgpa') &&
      (typeof value.cgpa !== 'number' || Number.isNaN(value.cgpa) || value.cgpa < 0 || value.cgpa > 4)) {
    errors.push({ field: 'cgpa', message: 'cgpa must be a number between 0 and 4' });
  }
  if (has('status') && !STATUSES.includes(value.status)) {
    errors.push({ field: 'status', message: `status must be one of: ${STATUSES.join(', ')}` });
  }
  if (partial && Object.keys(value).length === 0) {
    errors.push({ field: 'body', message: 'provide at least one updatable field' });
  }
  return { value, errors };
}

function createStore(seed = []) {
  const students = [];
  let nextId = 1;

  function insert(data) {
    const now = new Date().toISOString();
    const student = {
      id: nextId++,
      name: data.name,
      email: data.email,
      course: data.course,
      rollNo: data.rollNo || '',
      semester: data.semester ?? 1,
      cgpa: data.cgpa ?? null,
      status: data.status || 'active',
      createdAt: now,
      updatedAt: now,
    };
    students.push(student);
    return student;
  }

  for (const item of seed) {
    const { value, errors } = validateStudent(item);
    if (errors.length) throw new Error(`invalid seed student: ${JSON.stringify(errors)}`);
    insert(value);
  }

  function conflictFor(value, exceptId = null) {
    const clash = students.find((s) => s.id !== exceptId && (
      s.email === value.email ||
      (value.rollNo && s.rollNo && s.rollNo === value.rollNo)
    ));
    if (!clash) return null;
    return clash.email === value.email
      ? { field: 'email', message: 'a student with this email already exists' }
      : { field: 'rollNo', message: 'a student with this rollNo already exists' };
  }

  return {
    list({ search = '', course = '', status = '', sort = 'name', page = 1, limit = 20 } = {}) {
      const q = String(search).trim().toLowerCase();
      let rows = students.filter((s) =>
        (!q || [s.name, s.email, s.course, s.rollNo].join(' ').toLowerCase().includes(q)) &&
        (!course || s.course.toLowerCase() === String(course).trim().toLowerCase()) &&
        (!status || s.status === String(status).trim().toLowerCase()));
      const by = {
        name: (a, b) => a.name.localeCompare(b.name),
        newest: (a, b) => b.id - a.id,
        cgpa: (a, b) => (b.cgpa ?? -1) - (a.cgpa ?? -1),
        semester: (a, b) => a.semester - b.semester || a.name.localeCompare(b.name),
      }[sort] || ((a, b) => a.name.localeCompare(b.name));
      rows = [...rows].sort(by);

      const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
      const total = rows.length;
      const totalPages = Math.max(1, Math.ceil(total / safeLimit));
      const safePage = Math.min(totalPages, Math.max(1, parseInt(page, 10) || 1));
      const start = (safePage - 1) * safeLimit;
      return {
        data: rows.slice(start, start + safeLimit),
        pagination: { page: safePage, limit: safeLimit, total, totalPages },
      };
    },

    get(id) {
      return students.find((s) => s.id === id) || null;
    },

    create(input) {
      const { value, errors } = validateStudent(input);
      if (errors.length) return { errors };
      const conflict = conflictFor(value);
      if (conflict) return { conflict };
      return { student: insert(value) };
    },

    update(id, input, { partial = true } = {}) {
      const student = students.find((s) => s.id === id);
      if (!student) return { notFound: true };
      const { value, errors } = validateStudent(input, { partial });
      if (errors.length) return { errors };
      const conflict = conflictFor({ ...student, ...value }, id);
      if (conflict) return { conflict };
      Object.assign(student, value, { updatedAt: new Date().toISOString() });
      return { student };
    },

    remove(id) {
      const index = students.findIndex((s) => s.id === id);
      if (index === -1) return false;
      students.splice(index, 1);
      return true;
    },

    stats() {
      const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0]));
      const byCourse = {};
      let cgpaSum = 0;
      let cgpaCount = 0;
      for (const s of students) {
        byStatus[s.status] += 1;
        byCourse[s.course] = (byCourse[s.course] || 0) + 1;
        if (s.cgpa !== null) { cgpaSum += s.cgpa; cgpaCount += 1; }
      }
      return {
        total: students.length,
        byStatus,
        byCourse,
        averageCgpa: cgpaCount ? Math.round((cgpaSum / cgpaCount) * 100) / 100 : null,
      };
    },
  };
}

const SEED_STUDENTS = [
  { name: 'Ali Raza', email: 'ali.raza@example.com', course: 'BS Computer Science', rollNo: 'CS-101', semester: 7, cgpa: 3.4 },
  { name: 'Fatima Noor', email: 'fatima.noor@example.com', course: 'BS Software Engineering', rollNo: 'SE-204', semester: 5, cgpa: 3.8 },
  { name: 'Usman Tariq', email: 'usman.tariq@example.com', course: 'BS Computer Science', rollNo: 'CS-118', semester: 3, cgpa: 2.9 },
];

module.exports = { createStore, validateStudent, pickWritable, STATUSES, SEED_STUDENTS };
