'use strict';

// Student Management REST API — Node.js + Express.
// All rules live in logic.js; this file only maps HTTP <-> store calls
// and returns consistent JSON: { data } on success,
// { error: { code, message, details? } } on failure.

const express = require('express');
const { createStore, SEED_STUDENTS } = require('./logic');

function sendError(res, status, code, message, details) {
  const error = { code, message };
  if (details) error.details = details;
  return res.status(status).json({ error });
}

function parseId(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    sendError(res, 400, 'INVALID_ID', 'student id must be a positive integer');
    return null;
  }
  return id;
}

function createApp(store = createStore(SEED_STUDENTS)) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '10kb' }));

  app.get('/', (req, res) => res.json({
    data: {
      name: 'Student API Backend',
      version: '2.0.0',
      endpoints: [
        'GET /api/students?search=&course=&status=&sort=name|newest|cgpa|semester&page=&limit=',
        'GET /api/students/:id',
        'POST /api/students',
        'PUT /api/students/:id (full update)',
        'PATCH /api/students/:id (partial update)',
        'DELETE /api/students/:id',
        'GET /api/stats',
      ],
    },
  }));

  app.get('/api/stats', (req, res) => res.json({ data: store.stats() }));

  app.get('/api/students', (req, res) => {
    const { search, course, status, sort, page, limit } = req.query;
    res.json(store.list({ search, course, status, sort, page, limit }));
  });

  app.get('/api/students/:id', (req, res) => {
    const id = parseId(req, res);
    if (id === null) return;
    const student = store.get(id);
    if (!student) return sendError(res, 404, 'NOT_FOUND', 'student not found');
    return res.json({ data: student });
  });

  app.post('/api/students', (req, res) => {
    const result = store.create(req.body);
    if (result.errors) {
      return sendError(res, 422, 'VALIDATION_ERROR', 'student data is invalid', result.errors);
    }
    if (result.conflict) {
      return sendError(res, 409, 'CONFLICT', result.conflict.message, [result.conflict]);
    }
    res.set('Location', `/api/students/${result.student.id}`);
    return res.status(201).json({ data: result.student });
  });

  const update = (partial) => (req, res) => {
    const id = parseId(req, res);
    if (id === null) return;
    const result = store.update(id, req.body, { partial });
    if (result.notFound) return sendError(res, 404, 'NOT_FOUND', 'student not found');
    if (result.errors) {
      return sendError(res, 422, 'VALIDATION_ERROR', 'student data is invalid', result.errors);
    }
    if (result.conflict) {
      return sendError(res, 409, 'CONFLICT', result.conflict.message, [result.conflict]);
    }
    return res.json({ data: result.student });
  };
  app.put('/api/students/:id', update(false));
  app.patch('/api/students/:id', update(true));

  app.delete('/api/students/:id', (req, res) => {
    const id = parseId(req, res);
    if (id === null) return;
    if (!store.remove(id)) return sendError(res, 404, 'NOT_FOUND', 'student not found');
    return res.status(204).send();
  });

  app.use((req, res) => sendError(res, 404, 'NOT_FOUND', `route not found: ${req.method} ${req.path}`));

  // Invalid JSON / oversized body from express.json() lands here.
  app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
    if (err.type === 'entity.too.large') {
      return sendError(res, 413, 'PAYLOAD_TOO_LARGE', 'request body must be 10kb or smaller');
    }
    if (err instanceof SyntaxError) {
      return sendError(res, 400, 'INVALID_JSON', 'request body is not valid JSON');
    }
    return sendError(res, 500, 'INTERNAL_ERROR', 'something went wrong');
  });

  return app;
}

if (require.main === module) {
  const port = process.env.PORT || 3000;
  createApp().listen(port, () => console.log(`API running on http://localhost:${port}`));
}

module.exports = { createApp };
