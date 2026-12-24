const courses = require('./data/courses.json');

const PASS_MARK = 60;

const sameSkill = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const hasSkill = (skills, skill) => skills.some((s) => sameSkill(s, skill));

// Skills from the profile, plus those earned by passing a course.
function currentSkills(learner, progress) {
  const skills = [...learner.skills];
  for (const p of progress) {
    if (p.learnerId !== learner.id || p.status !== 'completed' || p.score < PASS_MARK) continue;
    const course = courses.find((c) => c.id === p.courseId);
    if (course && !hasSkill(skills, course.skill)) skills.push(course.skill);
  }
  return skills;
}

module.exports = { PASS_MARK, sameSkill, hasSkill, currentSkills };
