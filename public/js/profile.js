const form = document.getElementById('learner-form');
const cancelButton = document.getElementById('cancel-button');
let roles = [];
let editingId = null;

// Switches the form between adding (no learner) and editing.
function setForm(learner) {
  editingId = learner ? learner.id : null;
  form.reset();
  if (learner) {
    form.elements.name.value = learner.name;
    form.elements.skills.value = learner.skills.join(', ');
    form.elements.targetRoleId.value = learner.targetRoleId;
  }
  document.getElementById('form-title').textContent = learner ? `Edit ${learner.name}` : 'Add a learner';
  document.getElementById('save-button').textContent = learner ? 'Save changes' : 'Add learner';
  // The shared button style overrides the hidden attribute, so set display directly.
  cancelButton.style.display = learner ? '' : 'none';
}

function makeButton(text, className, onClick) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = text;
  button.addEventListener('click', onClick);
  return button;
}

function makeRow(learner) {
  const row = document.createElement('tr');
  row.insertCell().textContent = learner.name;

  const skillsCell = row.insertCell();
  for (const skill of learner.skills) {
    const tag = document.createElement('span');
    tag.className = 'tag';
    tag.textContent = skill;
    skillsCell.append(tag);
  }
  if (!learner.skills.length) skillsCell.textContent = 'None yet';

  const role = roles.find((r) => r.id === learner.targetRoleId);
  row.insertCell().textContent = role ? role.name : learner.targetRoleId;

  const gapLink = document.createElement('a');
  gapLink.href = `learning.html?learner=${encodeURIComponent(learner.id)}`;
  gapLink.textContent = 'View skill gap';

  row.insertCell().append(
    makeButton('Edit', 'secondary', () => {
      setForm(learner);
      form.elements.name.focus();
    }),
    ' ',
    makeButton('Delete', 'danger', () => deleteLearner(learner)),
    ' ',
    gapLink,
  );
  return row;
}

async function loadLearners() {
  const learners = await api('/api/learners');
  document.getElementById('learner-rows').replaceChildren(...learners.map(makeRow));
  document.getElementById('learner-table').hidden = learners.length === 0;
  document.getElementById('empty').hidden = learners.length > 0;
}

async function deleteLearner(learner) {
  if (!confirm(`Delete ${learner.name} and their progress?`)) return;
  try {
    await api(`/api/learners/${learner.id}`, { method: 'DELETE' });
    if (editingId === learner.id) setForm(null);
    await loadLearners();
    showMessage(`${learner.name} was deleted.`);
  } catch (err) {
    showMessage(err.message, true);
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const saveButton = document.getElementById('save-button');
  saveButton.disabled = true;
  try {
    const learner = await api(editingId ? `/api/learners/${editingId}` : '/api/learners', {
      method: editingId ? 'PUT' : 'POST',
      body: {
        name: form.elements.name.value,
        skills: form.elements.skills.value.split(','),
        targetRoleId: form.elements.targetRoleId.value,
      },
    });
    setForm(null);
    await loadLearners();
    showMessage(`${learner.name} was saved.`);
  } catch (err) {
    showMessage(err.message, true);
  } finally {
    saveButton.disabled = false;
  }
});

cancelButton.addEventListener('click', () => setForm(null));

async function start() {
  try {
    roles = await api('/api/roles');
    form.elements.targetRoleId.replaceChildren(
      new Option('Choose a role', ''),
      ...roles.map((role) => new Option(role.name, role.id)),
    );
    await loadLearners();
  } catch (err) {
    showMessage(err.message, true);
  }
}

start();
