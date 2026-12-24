// Shared helpers, loaded by every page before its own script.

async function api(path, options = {}) {
  const request = { ...options };
  if (options.body !== undefined) {
    request.headers = { 'Content-Type': 'application/json', ...options.headers };
    request.body = JSON.stringify(options.body);
  }
  const res = await fetch(path, request);
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data;
}

// Fills a dropdown with learners and preselects the one in ?learner=<id>.
async function fillLearnerSelect(selectElement) {
  const learners = await api('/api/learners');
  selectElement.replaceChildren(
    new Option('Choose a learner', ''),
    ...learners.map((learner) => new Option(learner.name, learner.id)),
  );
  const wanted = new URLSearchParams(location.search).get('learner');
  if (learners.some((learner) => learner.id === wanted)) selectElement.value = wanted;
  return learners;
}

function showMessage(text, isError = false) {
  const message = document.getElementById('message');
  message.textContent = text;
  message.classList.toggle('error', isError);
}
