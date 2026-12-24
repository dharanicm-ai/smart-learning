const main = document.querySelector('main');
const learnerSelect = document.createElement('select');
const courseSelect = document.createElement('select');
const statusSelect = document.createElement('select');
const scoreInput = document.createElement('input');
const scoreLabel = document.createElement('label');
const progressForm = document.createElement('form');
let progressRecords = [];
let currentLearnerId = '';

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function makeCard(title) {
  const card = element('section', undefined, 'card');
  card.append(element('h2', title));
  return card;
}

function syncScoreField() {
  const isCompleted = statusSelect.value === 'completed';
  scoreLabel.hidden = !isCompleted;
  scoreInput.required = isCompleted;
}

function syncFormForCourse() {
  const record = progressRecords.find((entry) => entry.courseId === courseSelect.value);
  statusSelect.value = record ? record.status : 'not_started';
  scoreInput.value = record && record.score !== null ? record.score : '';
  syncScoreField();
}

function renderSkills(container, title, skills) {
  const section = element('section');
  section.append(element('h3', title));
  if (skills.length === 0) {
    section.append(element('p', 'None'));
  } else {
    const list = element('ul');
    for (const skill of skills) list.append(element('li', skill));
    section.append(list);
  }
  container.append(section);
}

function renderReport(report) {
  const card = document.getElementById('report');
  card.replaceChildren(element('h2', `Report for ${report.learner.name}`));
  card.append(element('p', `Target role: ${report.role.name}`));

  const readiness = element('section');
  readiness.append(element('h3', `Role readiness: ${report.readinessPercent}%`));
  const bar = document.createElement('progress');
  bar.max = 100;
  bar.value = report.readinessPercent;
  bar.setAttribute('aria-label', 'Role readiness');
  readiness.append(bar);
  card.append(readiness);

  const skills = element('div', undefined, 'cards');
  renderSkills(skills, 'Current skills', report.currentSkills);
  renderSkills(skills, 'Missing skills', report.missingSkills);
  card.append(skills);

  const coursesSection = element('section');
  coursesSection.append(element('h3', 'Course progress'));
  if (report.courses.length === 0) {
    coursesSection.append(element('p', 'No courses tracked yet.'));
  } else {
    const wrapper = element('div', undefined, 'table-wrap');
    const table = document.createElement('table');
    const head = document.createElement('thead');
    const headerRow = document.createElement('tr');
    for (const label of ['Course', 'Status', 'Score']) {
      headerRow.append(element('th', label));
    }
    head.append(headerRow);
    table.append(head);

    const body = document.createElement('tbody');
    for (const course of report.courses) {
      const row = document.createElement('tr');
      row.append(element('td', course.title));
      row.append(element('td', course.status.replaceAll('_', ' ')));
      row.append(element('td', course.score === null ? 'Not scored' : String(course.score)));
      body.append(row);
    }
    table.append(body);
    wrapper.append(table);
    coursesSection.append(wrapper);
  }
  card.append(coursesSection);
}

async function loadLearner(learnerId) {
  currentLearnerId = learnerId;
  progressRecords = [];
  document.getElementById('report').replaceChildren();
  if (!learnerId) {
    return;
  }

  try {
    const [report, records] = await Promise.all([
      api(`/api/learners/${encodeURIComponent(learnerId)}/report`),
      api(`/api/learners/${encodeURIComponent(learnerId)}/progress`),
    ]);
    if (learnerId !== currentLearnerId) return; // a newer choice replaced this one
    progressRecords = records;
    renderReport(report);
    syncFormForCourse();
  } catch (error) {
    if (learnerId === currentLearnerId) showMessage(error.message, true);
  }
}

async function initialize() {
  main.replaceChildren();

  const learnerCard = makeCard('Learner');
  const learnerLabel = element('label', 'Choose a learner');
  learnerSelect.id = 'learner-select';
  learnerLabel.append(learnerSelect);
  learnerCard.append(learnerLabel);
  main.append(learnerCard);

  const formCard = makeCard('Track course progress');
  progressForm.id = 'progress-form';

  const courseLabel = element('label', 'Course');
  courseSelect.required = true;
  courseSelect.append(new Option('Choose a course', ''));
  courseLabel.append(courseSelect);
  progressForm.append(courseLabel);

  const statusLabel = element('label', 'Status');
  statusSelect.append(
    new Option('Not started', 'not_started'),
    new Option('In progress', 'in_progress'),
    new Option('Completed', 'completed'),
  );
  statusLabel.append(statusSelect);
  progressForm.append(statusLabel);

  scoreLabel.textContent = 'Score (0-100)';
  scoreInput.type = 'number';
  scoreInput.min = '0';
  scoreInput.max = '100';
  scoreInput.step = 'any';
  scoreLabel.append(scoreInput);
  progressForm.append(scoreLabel);

  const saveButton = element('button', 'Save progress');
  saveButton.type = 'submit';
  progressForm.append(saveButton);
  formCard.append(progressForm);
  main.append(formCard);

  const reportCard = makeCard('Learner report');
  reportCard.id = 'report';
  main.append(reportCard);

  let learnerListError;
  try {
    await fillLearnerSelect(learnerSelect);
  } catch (error) {
    learnerListError = error;
  }

  try {
    const courses = await api('/api/courses');
    courseSelect.replaceChildren(
      new Option('Choose a course', ''),
      ...courses.map((course) => new Option(course.title, course.id)),
    );
  } catch (error) {
    showMessage(error.message, true);
    return;
  }

  const requestedLearner = new URLSearchParams(location.search).get('learner');
  const initialLearner = requestedLearner || learnerSelect.value;
  if (learnerListError) {
    const suffix = requestedLearner ? ' Showing the learner from the URL.' : '';
    showMessage(`Could not load the learner list: ${learnerListError.message}.${suffix}`, true);
  }

  learnerSelect.addEventListener('change', () => {
    showMessage('');
    loadLearner(learnerSelect.value);
  });
  courseSelect.addEventListener('change', syncFormForCourse);
  statusSelect.addEventListener('change', syncScoreField);
  progressForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!currentLearnerId) {
      showMessage('Choose a learner before saving progress.', true);
      return;
    }

    const status = statusSelect.value;
    const body = {
      status,
      score: status === 'completed' ? Number(scoreInput.value) : null,
    };
    try {
      await api(
        `/api/learners/${encodeURIComponent(currentLearnerId)}/progress/${encodeURIComponent(courseSelect.value)}`,
        { method: 'PUT', body },
      );
      showMessage('Progress saved.');
      await loadLearner(currentLearnerId);
    } catch (error) {
      showMessage(error.message, true);
    }
  });

  if (initialLearner) await loadLearner(initialLearner);
  else if (!learnerListError) showMessage('Choose a learner to view their report.');
  else showMessage(`Could not load the learner list: ${learnerListError.message}.`, true);

  syncScoreField();
}

initialize();