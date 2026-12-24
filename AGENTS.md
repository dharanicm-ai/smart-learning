# AGENTS.md: Smart Learning Platform

Instructions for AI agents (and humans) building this project. Read the whole file before writing code.

## 1. Start here

Three members work in parallel, each on their own branch. Your user should tell you which member they are, for example:

> Read AGENTS.md. I am Member 2. Build my feature.

**If you have not been told the member number, ask before doing anything.** Then:

1. Read sections 2 to 6 (shared rules) and your own role in section 7.
2. Check that the foundation (section 5) is on `main`. If it is not, only Member 1 may continue, by building it.
3. Work on your own branch and edit only the files your role owns.
4. Finish with the checklist in section 8.

## 2. What we are building

A learner enters their skills and a target job role. The app finds the missing skills, recommends a course for each, tracks progress and scores, and shows a report.

Example: a learner knows Python and SQL and wants to be a Data Analyst. The role also needs Statistics and Power BI, so the app recommends a course for each of those two.

This is a small showcase for Docker and GitHub. **Keep it simple.**

| Question | Decision |
|---|---|
| Who uses it? | Learners and trainers share the same pages. There is no login. A trainer picks a learner from a dropdown and enters scores. |
| What is stored about a learner? | Name, current skills, target role. Completed courses come from progress records. |
| Where do role requirements come from? | A fixed file, `src/data/roles.json` |
| How is a gap found? | Required skills minus the skills the learner has, ignoring case |
| How is a course recommended? | Every course in `src/data/courses.json` that teaches a missing skill |
| How is progress recorded? | A status and a score (0 to 100) per learner and course |
| When does a course close a gap? | When its status is `completed` and its score is 60 or more |

## 3. Stack and rules

- Node.js 24, Express, CommonJS (`require`).
- Frontend: plain HTML, CSS and JavaScript, served by Express from `public/`.
- Storage: one JSON file, `data/db.json`, accessed only through `src/store.js`.
- Tests: the built-in `node:test` runner.

Do not:

- Add npm packages, a frontend framework, a database, a build step or authentication.
- Edit files owned by another member, or shared files, without the team agreeing.
- Change the API in section 6 on your own. Others are coding against it.
- Create or edit `Dockerfile`, `docker-compose.yml`, `.dockerignore` or `.github/`. The repo owner does these by hand using `githubInstructions.md`.
- Commit to `main`, force-push, or commit `node_modules/`, `data/` or secrets.
- Put user-entered text on the page with `innerHTML`. Use `textContent`.

## 4. Files and owners

```text
package.json, package-lock.json   shared
.gitignore                        shared
src/
  app.js                          shared   builds the Express app
  server.js                       shared   starts it
  store.js                        shared   reads and writes the JSON file
  skills.js                       shared   skill comparison helpers
  data/roles.json                 shared
  data/courses.json               shared
  routes/learners.js              Member 1
  routes/learning.js              Member 2
  routes/progress.js              Member 3
public/
  style.css, js/common.js         shared
  index.html, js/profile.js       Member 1   learner profile page
  learning.html, js/learning.js   Member 2   skill gap page
  progress.html, js/progress.js   Member 3   progress and report page
tests/
  health.test.js                  shared
  learners.test.js                Member 1
  learning.test.js                Member 2
  progress.test.js                Member 3
```

Shared files are created once in the foundation and then left alone. If one must change, make a small separate PR and tell the team.

## 5. Foundation (Member 1, before anyone else starts)

Branch: `feature/foundation`. Merge it into `main` before the other members create their branches.

### 5.1 Create these files exactly

`package.json`

```json
{
  "name": "smart-learning",
  "version": "1.0.0",
  "private": true,
  "scripts": {
    "start": "node src/server.js",
    "dev": "node --watch src/server.js",
    "test": "node --test"
  },
  "engines": { "node": ">=24" },
  "dependencies": { "express": "^5.0.0" }
}
```

`.gitignore` (the leading slash matters: `src/data/` must be committed)

```gitignore
node_modules/
/data/
.env
```

`src/app.js`

```js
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
```

`src/server.js`

```js
const app = require('./app');

const port = process.env.PORT || 3000;
const server = app.listen(port, (err) => {
  if (err) throw err;
  console.log(`Smart Learning running on http://localhost:${port}`);
});

process.on('SIGTERM', () => server.close(() => process.exit(0)));
```

`src/store.js`

```js
const fs = require('node:fs');
const path = require('node:path');

// DATA_DIR is read on each call so that tests can use a temporary folder.
function dbFile() {
  const dir = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
  return path.join(dir, 'db.json');
}

function readDb() {
  if (!fs.existsSync(dbFile())) return { learners: [], progress: [] };
  return JSON.parse(fs.readFileSync(dbFile(), 'utf8'));
}

function writeDb(db) {
  fs.mkdirSync(path.dirname(dbFile()), { recursive: true });
  fs.writeFileSync(dbFile(), JSON.stringify(db, null, 2));
}

module.exports = { readDb, writeDb };
```

`src/skills.js`

```js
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
```

`src/data/roles.json`

```json
[
  { "id": "data-analyst", "name": "Data Analyst", "skills": ["Python", "SQL", "Statistics", "Power BI"] },
  { "id": "web-developer", "name": "Web Developer", "skills": ["HTML", "CSS", "JavaScript", "Git"] },
  { "id": "devops-engineer", "name": "DevOps Engineer", "skills": ["Linux", "Git", "Docker", "CI/CD"] }
]
```

`src/data/courses.json`

```json
[
  { "id": "python-basics", "title": "Python Basics", "skill": "Python", "hours": 10 },
  { "id": "sql-essentials", "title": "SQL Essentials", "skill": "SQL", "hours": 8 },
  { "id": "statistics-intro", "title": "Introduction to Statistics", "skill": "Statistics", "hours": 12 },
  { "id": "power-bi-dashboards", "title": "Power BI Dashboards", "skill": "Power BI", "hours": 6 },
  { "id": "html-foundations", "title": "HTML Foundations", "skill": "HTML", "hours": 4 },
  { "id": "css-layouts", "title": "CSS Layouts", "skill": "CSS", "hours": 6 },
  { "id": "javascript-basics", "title": "JavaScript Basics", "skill": "JavaScript", "hours": 12 },
  { "id": "git-github", "title": "Git and GitHub", "skill": "Git", "hours": 3 },
  { "id": "linux-command-line", "title": "Linux Command Line", "skill": "Linux", "hours": 6 },
  { "id": "docker-fundamentals", "title": "Docker Fundamentals", "skill": "Docker", "hours": 8 },
  { "id": "github-actions-cicd", "title": "CI/CD with GitHub Actions", "skill": "CI/CD", "hours": 5 }
]
```

`src/routes/learners.js`, `src/routes/learning.js` and `src/routes/progress.js` all start as this stub:

```js
const express = require('express');
const router = express.Router();

module.exports = router;
```

`tests/health.test.js`

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const app = require('../src/app');

test('health endpoint returns ok', async () => {
  const server = app.listen(0);
  try {
    const res = await fetch(`http://localhost:${server.address().port}/api/health`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { status: 'ok' });
  } finally {
    server.close();
  }
});
```

### 5.2 Create the page shells

- `public/style.css`: a small, clean, responsive stylesheet with styles for the nav, cards, forms, tables, buttons, error messages and a progress bar.
- `public/js/common.js`, loaded by every page before its own script, with these global functions:
  - `api(path, options)`: calls `fetch`, sends `options.body` as JSON, returns the parsed JSON (or `null` for a 204), and throws an `Error` with the server's `error` message on failure.
  - `fillLearnerSelect(selectElement)`: loads the learners into a dropdown, preselects the one in the `?learner=<id>` URL parameter, and returns the list.
  - `showMessage(text, isError)`: writes to the page's `<p id="message" role="status">`.
- `public/index.html`, `public/learning.html`, `public/progress.html`: each with the same nav (Profile, Skill Gap, Progress & Report), a heading, `<p id="message" role="status"></p>` and an empty `<main>`. Each loads `common.js`, then its own script.
- `public/js/profile.js`, `public/js/learning.js`, `public/js/progress.js`: empty files.

### 5.3 Finish

Run `npm install` (this creates `package-lock.json`, which must be committed), then `npm test` and `npm start`.

## 6. API contract

All bodies are JSON. Errors look like `{ "error": "message" }`: 400 for invalid input, 404 for an unknown learner, role or course in the URL. A `targetRoleId` in a body that does not exist is a 400.

| Method and path | Owner | Success |
|---|---|---|
| `GET /api/health` | foundation | 200 `{ status }` |
| `GET /api/roles` | foundation | 200 list of roles |
| `GET /api/courses` | foundation | 200 list of courses |
| `GET /api/learners` | Member 1 | 200 list of learners |
| `POST /api/learners` | Member 1 | 201 learner |
| `GET /api/learners/:id` | Member 1 | 200 learner |
| `PUT /api/learners/:id` | Member 1 | 200 learner |
| `DELETE /api/learners/:id` | Member 1 | 204, also deletes their progress |
| `GET /api/learners/:id/gap` | Member 2 | 200 gap |
| `GET /api/learners/:id/progress` | Member 3 | 200 list of progress records |
| `PUT /api/learners/:id/progress/:courseId` | Member 3 | 200 progress record |
| `GET /api/learners/:id/report` | Member 3 | 200 report |

**Learner** (`id` comes from `crypto.randomUUID()`; POST and PUT take the other three fields)

```json
{ "id": "a1b2", "name": "Asha", "skills": ["Python", "SQL"], "targetRoleId": "data-analyst" }
```

**Gap**

```json
{
  "learnerId": "a1b2",
  "role": { "id": "data-analyst", "name": "Data Analyst" },
  "matchedSkills": ["Python", "SQL"],
  "missingSkills": ["Statistics", "Power BI"],
  "recommendations": [
    { "id": "statistics-intro", "title": "Introduction to Statistics", "skill": "Statistics", "hours": 12 },
    { "id": "power-bi-dashboards", "title": "Power BI Dashboards", "skill": "Power BI", "hours": 6 }
  ]
}
```

**Progress record** (PUT takes `status` and `score`; there is at most one record per learner and course)

```json
{ "learnerId": "a1b2", "courseId": "statistics-intro", "status": "completed", "score": 85 }
```

- `status` is `not_started`, `in_progress` or `completed`.
- `score` is a number from 0 to 100, required when `completed`. For any other status, store `null`.

**Report**

```json
{
  "learner": { "id": "a1b2", "name": "Asha", "skills": ["Python", "SQL"], "targetRoleId": "data-analyst" },
  "role": { "id": "data-analyst", "name": "Data Analyst" },
  "currentSkills": ["Python", "SQL", "Statistics"],
  "missingSkills": ["Power BI"],
  "readinessPercent": 75,
  "courses": [
    { "courseId": "statistics-intro", "title": "Introduction to Statistics", "status": "completed", "score": 85 }
  ]
}
```

- `readinessPercent` is required skills held divided by required skills, times 100, rounded.
- `courses` lists the learner's progress records with course titles.

**Database** (`data/db.json`): `{ "learners": [], "progress": [] }`

## 7. Roles

### Member 1: Foundation and learner profiles

- Branches: `feature/foundation` first, then `feature/learner-profile`
- Owns: `routes/learners.js`, `index.html`, `js/profile.js`, `tests/learners.test.js`

Build:

1. The five learner endpoints. Trim the name and skills, drop empty skills and case-insensitive duplicates. Require a non-empty name, an array of string skills (it may be empty) and an existing role.
2. The profile page: a form with name, skills (comma-separated) and a role dropdown; and a table of learners with Edit, Delete (ask first) and a "View skill gap" link to `learning.html?learner=<id>`.

Tests: create and fetch a learner; empty name gives 400; unknown role gives 400; update works; delete also removes that learner's progress.

### Member 2: Skill gap and recommendations

- Branch: `feature/skill-gap`
- Owns: `routes/learning.js`, `learning.html`, `js/learning.js`, `tests/learning.test.js`

Build:

1. `GET /:id/gap`, using `currentSkills` and `hasSkill` from `src/skills.js`. Keep skills in the role's order.
2. The skill gap page: a learner dropdown, matched skills in green, missing skills in red (with text labels, not colour alone), a card per recommended course, and a "Track progress" link to `progress.html?learner=<id>`. Show a success message when nothing is missing.

Tests: the Python + SQL example gives Statistics and Power BI; matching ignores case; a passed course closes its gap; a score below 60 does not; unknown learner gives 404.

### Member 3: Progress tracking and report

- Branch: `feature/progress-report`
- Owns: `routes/progress.js`, `progress.html`, `js/progress.js`, `tests/progress.test.js`

Build:

1. The two progress endpoints and the report endpoint. PUT updates an existing record rather than adding a second one. Use `src/skills.js` for the report's skills.
2. The progress page: a learner dropdown; a form to choose a course, status and score; and the report with a readiness bar, current skills, missing skills and a course table. Refresh the report after each save.

Tests: save and update a record; `completed` without a score gives 400; a score of 101 gives 400; an unknown course gives 404; the report example gives 75 percent.

### Working before the others have merged

Members 2 and 3 do not need Member 1's endpoints. In tests, write a learner straight to the store:

```js
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'smart-learning-'));

const { writeDb } = require('../src/store');

writeDb({
  learners: [{ id: 'l1', name: 'Asha', skills: ['Python', 'SQL'], targetRoleId: 'data-analyst' }],
  progress: [],
});
```

**Every test file that touches learners or progress must set `DATA_DIR` like this**, so tests never change real data. To try a page by hand, put the same object in `data/db.json` (not committed). The learner dropdown stays empty until Member 1's `GET /api/learners` is merged; until then, use `?learner=l1` in the URL and have your page read that parameter.

## 8. Before opening a pull request

- [ ] `npm test` passes.
- [ ] `npm start` runs and your page works at http://localhost:3000 with no console errors.
- [ ] `git diff --name-only origin/main...HEAD` lists only files you own.
- [ ] Your branch includes the latest `main`.
- [ ] The PR says what was built and how to check it.

Commit messages: `feat: add skill gap endpoint`, `fix: ...`, `test: ...`, `docs: ...`.

Ask your user before pushing or opening the PR. Another member reviews and merges it.
