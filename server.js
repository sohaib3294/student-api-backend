// Student Management REST API — Node.js + Express
const express = require('express');
const app = express();
app.use(express.json());
let students = [], nextId = 1;
app.get('/api/students', (req, res) => res.json(students));
app.get('/api/students/:id', (req, res) => {
  const s = students.find(x => x.id == req.params.id);
  s ? res.json(s) : res.status(404).json({ error: 'Student not found' });
});
app.post('/api/students', (req, res) => {
  const { name, email, course } = req.body;
  if (!name || !email || !course) return res.status(400).json({ error: 'name, email, course required' });
  const s = { id: nextId++, name, email, course };
  students.push(s); res.status(201).json(s);
});
app.put('/api/students/:id', (req, res) => {
  const s = students.find(x => x.id == req.params.id);
  if (!s) return res.status(404).json({ error: 'Student not found' });
  Object.assign(s, req.body); res.json(s);
});
app.delete('/api/students/:id', (req, res) => {
  students = students.filter(x => x.id != req.params.id);
  res.json({ message: 'Deleted' });
});
app.listen(3000, () => console.log('API running on http://localhost:3000'));
