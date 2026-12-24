const express = require('express');
const router = express.Router();

const courses = require('../data/courses.json');
const roles = require('../data/roles.json');
const { currentSkills, hasSkill } = require('../skills');
const { readDb, writeDb } = require('../store');

const STATUSES = new Set(['not_started', 'in_progress', 'completed']);

function findLearner(id, res) {
  const db = readDb();
  const learner = db.learners.find((entry) => entry.id === id);
  if (!learner) {
    res.status(404).json({ error: 'Learner not found' });
    return null;
  }
  return { db, learner };
}

router.get('/:id/progress', (req, res) => {
  const result = findLearner(req.params.id, res);
  if (!result) return;

  res.json(result.db.progress.filter((entry) => entry.learnerId === result.learner.id));
});

router.put('/:id/progress/:courseId', (req, res) => {
  const result = findLearner(req.params.id, res);
  if (!result) return;

  const course = courses.find((entry) => entry.id === req.params.courseId);
  if (!course) return res.status(404).json({ error: 'Course not found' });

  const { status, score } = req.body || {};
  if (!STATUSES.has(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }
  if (
    status === 'completed' &&
    (typeof score !== 'number' || !Number.isFinite(score) || score < 0 || score > 100)
  ) {
    return res.status(400).json({ error: 'Completed courses require a score from 0 to 100' });
  }

  const progress = result.db.progress.find(
    (entry) => entry.learnerId === result.learner.id && entry.courseId === course.id,
  );
  const record = {
    learnerId: result.learner.id,
    courseId: course.id,
    status,
    score: status === 'completed' ? score : null,
  };

  if (progress) Object.assign(progress, record);
  else result.db.progress.push(record);
  writeDb(result.db);

  res.json(record);
});

router.get('/:id/report', (req, res) => {
  const result = findLearner(req.params.id, res);
  if (!result) return;

  const role = roles.find((entry) => entry.id === result.learner.targetRoleId);
  if (!role) return res.status(404).json({ error: 'Role not found' });

  const progress = result.db.progress.filter(
    (entry) => entry.learnerId === result.learner.id,
  );
  const skills = currentSkills(result.learner, progress);
  const missingSkills = role.skills.filter((skill) => !hasSkill(skills, skill));

  res.json({
    learner: result.learner,
    role: { id: role.id, name: role.name },
    currentSkills: skills,
    missingSkills,
    readinessPercent: role.skills.length
      ? Math.round(((role.skills.length - missingSkills.length) / role.skills.length) * 100)
      : 100,
    courses: progress.map((entry) => {
      const course = courses.find((candidate) => candidate.id === entry.courseId);
      return {
        courseId: entry.courseId,
        title: course.title,
        status: entry.status,
        score: entry.score,
      };
    }),
  });
});

module.exports = router;
