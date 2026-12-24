const express = require('express');
const router = express.Router();
const { readDb } = require('../store');
const roles = require('../data/roles.json');
const courses = require('../data/courses.json');
const { currentSkills, hasSkill } = require('../skills');

router.get('/:id/gap', (req, res) => {
  const db = readDb();
  const learner = db.learners.find((item) => item.id === req.params.id);
  if (!learner) return res.status(404).json({ error: 'Learner not found' });

  const role = roles.find((item) => item.id === learner.targetRoleId);
  if (!role) return res.status(404).json({ error: 'Role not found' });

  const skills = currentSkills(learner, db.progress);
  const matchedSkills = role.skills.filter((skill) => hasSkill(skills, skill));
  const missingSkills = role.skills.filter((skill) => !hasSkill(skills, skill));
  const recommendations = courses.filter((course) =>
    missingSkills.some((skill) => hasSkill([course.skill], skill)),
  );

  res.json({
    learnerId: learner.id,
    role: { id: role.id, name: role.name },
    matchedSkills,
    missingSkills,
    recommendations,
  });
});

module.exports = router;
