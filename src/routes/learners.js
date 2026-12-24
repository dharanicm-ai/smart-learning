const crypto = require('node:crypto');
const express = require('express');
const roles = require('../data/roles.json');
const { readDb, writeDb } = require('../store');
const { hasSkill } = require('../skills');

const router = express.Router();

// Returns { error } when the input is invalid, otherwise { value } with clean data.
function parseLearner(body) {
  const { name, skills, targetRoleId } = body || {};
  if (typeof name !== 'string' || !name.trim()) return { error: 'Name is required' };
  if (!Array.isArray(skills) || skills.some((s) => typeof s !== 'string')) {
    return { error: 'Skills must be a list of text values' };
  }
  if (!roles.some((role) => role.id === targetRoleId)) {
    return { error: 'Choose a valid target role' };
  }

  const cleanSkills = [];
  for (const skill of skills.map((s) => s.trim())) {
    if (skill && !hasSkill(cleanSkills, skill)) cleanSkills.push(skill);
  }
  return { value: { name: name.trim(), skills: cleanSkills, targetRoleId } };
}

const notFound = (res) => res.status(404).json({ error: 'Learner not found' });

router.get('/', (req, res) => {
  res.json(readDb().learners);
});

router.post('/', (req, res) => {
  const { error, value } = parseLearner(req.body);
  if (error) return res.status(400).json({ error });

  const db = readDb();
  const learner = { id: crypto.randomUUID(), ...value };
  db.learners.push(learner);
  writeDb(db);
  res.status(201).json(learner);
});

router.get('/:id', (req, res) => {
  const learner = readDb().learners.find((l) => l.id === req.params.id);
  if (!learner) return notFound(res);
  res.json(learner);
});

router.put('/:id', (req, res) => {
  const db = readDb();
  const learner = db.learners.find((l) => l.id === req.params.id);
  if (!learner) return notFound(res);

  const { error, value } = parseLearner(req.body);
  if (error) return res.status(400).json({ error });

  Object.assign(learner, value);
  writeDb(db);
  res.json(learner);
});

router.delete('/:id', (req, res) => {
  const db = readDb();
  if (!db.learners.some((l) => l.id === req.params.id)) return notFound(res);

  db.learners = db.learners.filter((l) => l.id !== req.params.id);
  db.progress = db.progress.filter((p) => p.learnerId !== req.params.id);
  writeDb(db);
  res.status(204).end();
});

module.exports = router;
