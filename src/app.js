const path = require('node:path');
const express = require('express');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.get('/api/roles', (req, res) => res.json(require('./data/roles.json')));
app.get('/api/courses', (req, res) => res.json(require('./data/courses.json')));

app.use('/api/learners', require('./routes/learners'));
app.use('/api/learners', require('./routes/learning'));
app.use('/api/learners', require('./routes/progress'));

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));
app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status === 500) console.error(err);
  res.status(status).json({ error: status === 500 ? 'Server error' : err.message });
});

module.exports = app;
