const main = document.querySelector('main');
const learnerSelect = document.createElement('label');
learnerSelect.textContent = 'Learner';

const select = document.createElement('select');
learnerSelect.append(select);
main.append(learnerSelect);

let latestRequest = 0;

async function renderGap(learnerId) {
  const request = ++latestRequest;
  main.querySelectorAll('[data-gap]').forEach((element) => element.remove());

  if (!learnerId) {
    showMessage('');
    return;
  }

  try {
    const gap = await api(`/api/learners/${encodeURIComponent(learnerId)}/gap`);
    if (request !== latestRequest) return; // a newer choice replaced this one
    const roleCard = document.createElement('section');
    roleCard.className = 'card';
    roleCard.dataset.gap = 'true';
    const roleHeading = document.createElement('h2');
    roleHeading.textContent = gap.role.name;
    roleCard.append(roleHeading);

    const matchedHeading = document.createElement('h3');
    matchedHeading.textContent = 'Matched skills';
    roleCard.append(matchedHeading);
    if (gap.matchedSkills.length) {
      gap.matchedSkills.forEach((skill) => {
        const tag = document.createElement('span');
        tag.className = 'tag good';
        tag.textContent = `Matched: ${skill}`;
        roleCard.append(tag);
      });
    } else {
      const none = document.createElement('p');
      none.textContent = 'No matched skills';
      roleCard.append(none);
    }

    const missingHeading = document.createElement('h3');
    missingHeading.textContent = 'Missing skills';
    roleCard.append(missingHeading);
    if (gap.missingSkills.length) {
      gap.missingSkills.forEach((skill) => {
        const tag = document.createElement('span');
        tag.className = 'tag bad';
        tag.textContent = `Missing: ${skill}`;
        roleCard.append(tag);
      });
    } else {
      const none = document.createElement('p');
      none.textContent = 'No missing skills';
      roleCard.append(none);
    }
    main.append(roleCard);

    if (gap.recommendations.length) {
      const courseHeading = document.createElement('h2');
      courseHeading.dataset.gap = 'true';
      courseHeading.textContent = 'Recommended courses';
      main.append(courseHeading);

      const cards = document.createElement('div');
      cards.className = 'cards';
      cards.dataset.gap = 'true';
      gap.recommendations.forEach((course) => {
        const card = document.createElement('article');
        card.className = 'card';
        const title = document.createElement('h3');
        title.textContent = course.title;
        const skill = document.createElement('p');
        skill.textContent = `Skill: ${course.skill}`;
        const hours = document.createElement('p');
        hours.textContent = `${course.hours} hours`;
        card.append(title, skill, hours);
        cards.append(card);
      });
      main.append(cards);
    }

    const trackLink = document.createElement('a');
    trackLink.className = 'button';
    trackLink.href = `progress.html?learner=${encodeURIComponent(learnerId)}`;
    trackLink.textContent = 'Track progress';
    trackLink.dataset.gap = 'true';
    main.append(trackLink);

    if (!gap.missingSkills.length) showMessage('Great! This learner has no missing skills.');
    else showMessage('');
  } catch (error) {
    if (request === latestRequest) showMessage(error.message, true);
  }
}

select.addEventListener('change', () => renderGap(select.value));

(async () => {
  try {
    await fillLearnerSelect(select);
  } catch (error) {
    showMessage(error.message, true);
  }

  const wanted = new URLSearchParams(location.search).get('learner');
  if (wanted) {
    const hasOption = Array.from(select.options).some((option) => option.value === wanted);
    if (!hasOption) select.add(new Option(wanted, wanted));
    select.value = wanted;
    await renderGap(wanted);
  }
})();