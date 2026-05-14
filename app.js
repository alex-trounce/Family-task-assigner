const SUPABASE_URL = 'https://vuytmtdofkexkqiagtng.supabase.co';
const SUPABASE_KEY = 'sb_publishable_8mzgJoODaKom4s9pJJEJ2Q_vlY4D47E';
const USER_STORAGE_KEY = 'family_tasks_user';

// Mama, Daddy, Sasha can assign tasks; James and William can only view + complete their own
const ASSIGNERS = new Set(['Mama', 'Daddy', 'Sasha']);

const FILTER_TITLES = {
  'my-tasks':      'My Tasks',
  'all-tasks':     'All Tasks',
  'assigned-by-me': 'Assigned By Me',
};

let currentUser = null;
let currentFilter = 'my-tasks';
let db = null;
let realtimeChannel = null;

function isAssigner() { return ASSIGNERS.has(currentUser); }

// ── Init ──────────────────────────────────────────────────────────────────────

function init() {
  currentUser = localStorage.getItem(USER_STORAGE_KEY);
  if (currentUser) {
    startApp();
  } else {
    show('picker-screen');
  }
}

function startApp() {
  db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  document.getElementById('current-user-name').textContent = currentUser;
  show('app-screen');
  applyRoleUI();
  subscribeToTasks();
  loadTasks();
}

// ── Role UI ───────────────────────────────────────────────────────────────────

function applyRoleUI() {
  const assigner = isAssigner();

  // Assign button: only visible to assigners
  document.getElementById('new-task-btn').classList.toggle('hidden', !assigner);

  // "Assigned By Me" filter: meaningless for viewers, hide it
  document.querySelector('[data-filter="assigned-by-me"]').classList.toggle('hidden', !assigner);

  // If a viewer somehow ends up on 'assigned-by-me', reset to my-tasks
  if (!assigner && currentFilter === 'assigned-by-me') {
    setFilter('my-tasks');
  }
}

function setFilter(filter) {
  currentFilter = filter;
  document.querySelectorAll('.filter-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.filter === filter);
  });
  document.getElementById('filter-title').textContent = FILTER_TITLES[filter];
}

// ── DB helpers ────────────────────────────────────────────────────────────────

async function fetchTasks() {
  const { data, error } = await db
    .from('tasks')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) { console.error('fetchTasks:', error); return []; }
  return data;
}

async function createTask(fields) {
  const { error } = await db.from('tasks').insert({
    ...fields,
    created_by: currentUser,
    completed: false,
  });
  if (error) console.error('createTask:', error);
}

async function setCompleted(id, completed) {
  const { error } = await db.from('tasks').update({ completed }).eq('id', id);
  if (error) console.error('setCompleted:', error);
}

async function deleteTask(id) {
  const { error } = await db.from('tasks').delete().eq('id', id);
  if (error) console.error('deleteTask:', error);
}

// ── Real-time ─────────────────────────────────────────────────────────────────

function subscribeToTasks() {
  realtimeChannel = db
    .channel('tasks')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, loadTasks)
    .subscribe();
}

window.addEventListener('beforeunload', () => {
  if (realtimeChannel) db.removeChannel(realtimeChannel);
});

// ── UI rendering ──────────────────────────────────────────────────────────────

async function loadTasks() {
  const all = await fetchTasks();
  renderTasks(all);
}

function filterTasks(tasks) {
  if (currentFilter === 'my-tasks')       return tasks.filter(t => t.assigned_to === currentUser);
  if (currentFilter === 'assigned-by-me') return tasks.filter(t => t.created_by === currentUser);
  return tasks;
}

function renderTasks(all) {
  const tasks = filterTasks(all);
  const list = document.getElementById('task-list');

  if (!tasks.length) {
    list.innerHTML = '<p class="empty-state">No tasks here.</p>';
    return;
  }

  list.innerHTML = tasks.map(taskHTML).join('');

  list.querySelectorAll('.complete-checkbox:not([disabled])').forEach(cb => {
    cb.addEventListener('change', e => setCompleted(e.target.dataset.id, e.target.checked));
  });

  list.querySelectorAll('.delete-btn').forEach(btn => {
    btn.addEventListener('click', e => deleteTask(e.target.dataset.id));
  });
}

function taskHTML(task) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const due = task.due_date ? new Date(task.due_date + 'T00:00:00') : null;
  const overdue = due && !task.completed && due < today;
  const dueFmt = due ? due.toLocaleDateString('en-US', { weekday: 'long' }) : '';

  // Viewers can only toggle tasks assigned to them
  const canToggle = isAssigner() || task.assigned_to === currentUser;

  return `
    <div class="task-item${task.completed ? ' completed' : ''}${overdue ? ' overdue' : ''}">
      <label class="task-check">
        <input type="checkbox" class="complete-checkbox"
          data-id="${task.id}"
          ${task.completed ? 'checked' : ''}
          ${canToggle ? '' : 'disabled'}>
      </label>
      <div class="task-body">
        <div class="task-title">${esc(task.title)}</div>
        ${task.description ? `<div class="task-desc">${esc(task.description)}</div>` : ''}
        <div class="task-meta">
          <span class="assignee">${esc(task.assigned_to)}</span>
          ${dueFmt ? `<span class="due-date${overdue ? ' overdue-label' : ''}">${dueFmt}</span>` : ''}
          <span class="created-by">by ${esc(task.created_by)}</span>
        </div>
      </div>
      ${isAssigner() ? `<button class="delete-btn" data-id="${task.id}" title="Delete">×</button>` : ''}
    </div>`;
}

function esc(str) {
  const d = document.createElement('div');
  d.appendChild(document.createTextNode(str ?? ''));
  return d.innerHTML;
}

// ── Event handlers ────────────────────────────────────────────────────────────

document.querySelectorAll('.name-btn').forEach(btn => {
  btn.addEventListener('click', e => {
    currentUser = e.target.dataset.name;
    localStorage.setItem(USER_STORAGE_KEY, currentUser);
    startApp();
  });
});


document.querySelectorAll('.filter-btn').forEach(btn => {
  btn.addEventListener('click', e => {
    setFilter(e.target.dataset.filter);
    loadTasks();
  });
});

document.getElementById('new-task-btn').addEventListener('click', openModal);

document.getElementById('cancel-btn').addEventListener('click', closeModal);
document.getElementById('task-modal').addEventListener('click', e => {
  if (e.target === document.getElementById('task-modal')) closeModal();
});

document.getElementById('task-form').addEventListener('submit', async e => {
  e.preventDefault();
  if (!isAssigner()) return; // guard: should never reach here via UI
  const btn = document.getElementById('submit-btn');
  btn.disabled = true;

  await createTask({
    title:       document.getElementById('task-title').value.trim(),
    description: document.getElementById('task-description').value.trim() || null,
    assigned_to: document.getElementById('task-assignee').value,
    due_date:    document.getElementById('task-due-date').value || null,
  });

  btn.disabled = false;
  closeModal();
});

// ── Helpers ───────────────────────────────────────────────────────────────────

function show(screenId) {
  document.querySelectorAll('.screen').forEach(s => s.classList.add('hidden'));
  document.getElementById(screenId).classList.remove('hidden');
}

function openModal() {
  document.getElementById('task-assignee').value = currentUser;
  document.getElementById('task-modal').classList.remove('hidden');
  document.getElementById('task-title').focus();
}

function closeModal() {
  document.getElementById('task-modal').classList.add('hidden');
  document.getElementById('task-form').reset();
}

// ── Start ─────────────────────────────────────────────────────────────────────

init();
