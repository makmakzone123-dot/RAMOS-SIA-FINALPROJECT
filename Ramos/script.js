// ── State ──
const API = '';
let token = localStorage.getItem('tf_token') || null;
let currentUser = null;
let categories = [];
let currentFilter = 'all';
let currentPriority = '';
let currentPage = 'dashboard';
let editingTaskId = null;
let editingCatId = null;
let currentCatId = null;

const COLORS = ['#2563eb','#16a34a','#d97706','#dc2626','#7c3aed','#db2777','#0891b2','#65a30d','#ea580c','#6366f1'];

// ── Init ──
(async function init() {
  if (token) {
    try {
      const r = await api('GET', '/api/me');
      currentUser = r;
      showApp();
    } catch { logout(); }
  }
})();

// ── API ──
async function api(method, path, body) {
  const opts = { method, headers: { 'Content-Type': 'application/json' } };
  if (token) opts.headers['Authorization'] = token;
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(API + path, opts);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Error');
  return data;
}

// ── Auth ──
document.querySelectorAll('.auth-tab').forEach(t => {
  t.onclick = () => {
    document.querySelectorAll('.auth-tab').forEach(x => x.classList.remove('active'));
    t.classList.add('active');
    document.getElementById('login-form').style.display = t.dataset.tab === 'login' ? 'block' : 'none';
    document.getElementById('register-form').style.display = t.dataset.tab === 'register' ? 'block' : 'none';
    document.getElementById('auth-error').classList.remove('show');
  };
});

['login-username', 'login-password'].forEach(id => {
  document.getElementById(id).addEventListener('keydown', e => { if (e.key === 'Enter') doLogin(); });
});
['reg-name', 'reg-username', 'reg-password'].forEach(id => {
  document.getElementById(id).addEventListener('keydown', e => { if (e.key === 'Enter') doRegister(); });
});

async function doLogin() {
  const username = document.getElementById('login-username').value.trim();
  const password = document.getElementById('login-password').value;
  try {
    const r = await api('POST', '/api/login', { username, password });
    token = r.token; currentUser = r.user;
    localStorage.setItem('tf_token', token);
    showApp();
  } catch (e) {
    showAuthError(e.message);
  }
}

async function doRegister() {
  const name = document.getElementById('reg-name').value.trim();
  const username = document.getElementById('reg-username').value.trim();
  const password = document.getElementById('reg-password').value;
  try {
    const r = await api('POST', '/api/register', { name, username, password });
    token = r.token; currentUser = r.user;
    localStorage.setItem('tf_token', token);
    showApp();
  } catch (e) {
    showAuthError(e.message);
  }
}

function showAuthError(msg) {
  const el = document.getElementById('auth-error');
  el.textContent = msg; el.classList.add('show');
}

async function doLogout() {
  try { await api('POST', '/api/logout'); } catch {}
  logout();
}

function logout() {
  token = null; localStorage.removeItem('tf_token');
  document.getElementById('auth-screen').classList.add('active');
  document.getElementById('app').style.display = 'none';
}

// ── App Shell ──
function showApp() {
  document.getElementById('auth-screen').classList.remove('active');
  document.getElementById('app').style.display = 'flex';
  document.getElementById('user-avatar').textContent = currentUser.name[0].toUpperCase();
  document.getElementById('user-name-display').textContent = currentUser.name;
  document.getElementById('user-handle-display').textContent = '@' + currentUser.username;
  loadAll();
}

async function loadAll() {
  await loadCategories();
  await refreshCurrentPage();
  await loadStats();
}

async function loadCategories() {
  categories = await api('GET', '/api/categories');
  renderSidebarCats();
  populateCatSelect();
  renderCategoriesPage();
}

function renderSidebarCats() {
  const el = document.getElementById('sidebar-cats');
  el.innerHTML = categories.map(c => `
    <div class="nav-item" data-page="cat-${c.id}" onclick="showCatTasks(${c.id}, '${escHtml(c.name)}')">
      <span class="cat-dot" style="background:${c.color}"></span>
      ${escHtml(c.name)}
    </div>
  `).join('');
}

function populateCatSelect() {
  const sel = document.getElementById('task-category');
  sel.innerHTML = '<option value="">— None —</option>' +
    categories.map(c => `<option value="${c.id}">${escHtml(c.name)}</option>`).join('');
}

async function loadStats() {
  const s = await api('GET', '/api/tasks/stats');
  document.getElementById('stat-total').textContent = s.total;
  document.getElementById('stat-active').textContent = s.active;
  document.getElementById('stat-completed').textContent = s.completed;
  document.getElementById('stat-overdue').textContent = s.overdue;
  document.getElementById('active-badge').textContent = s.active;
  const ob = document.getElementById('overdue-badge');
  ob.textContent = s.overdue;
  ob.style.display = s.overdue > 0 ? 'inline-flex' : 'none';
}

// ── Pages ──
function showPage(page) {
  currentPage = page;
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));

  const p = document.getElementById('page-' + page);
  if (p) p.classList.add('active');

  const nav = document.querySelector(`[data-page="${page}"]`);
  if (nav) nav.classList.add('active');

  const titles = { dashboard:'Dashboard', tasks:'All Tasks', overdue:'Overdue', categories:'Categories' };
  document.getElementById('page-title').textContent = titles[page] || 'Tasks';

  // close sidebar on mobile
  document.getElementById('sidebar').classList.remove('open');

  refreshCurrentPage();
}

function showCatTasks(catId, catName) {
  currentCatId = catId; currentPage = 'cat-' + catId;
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.getElementById('page-cat-tasks').classList.add('active');
  const nav = document.querySelector(`[data-page="cat-${catId}"]`);
  if (nav) nav.classList.add('active');
  document.getElementById('page-title').textContent = catName;
  document.getElementById('sidebar').classList.remove('open');
  loadCatTasks(catId);
}

async function refreshCurrentPage() {
  if (currentPage === 'dashboard') await loadDashboard();
  else if (currentPage === 'tasks') await loadAllTasks();
  else if (currentPage === 'overdue') await loadOverdue();
  else if (currentPage === 'categories') await renderCategoriesPage();
  else if (currentPage.startsWith('cat-')) await loadCatTasks(currentCatId);
}

async function loadDashboard() {
  const tasks = await api('GET', '/api/tasks');
  const el = document.getElementById('dashboard-tasks');
  const recent = tasks.slice(0, 8);
  el.innerHTML = recent.length ? recent.map(renderTask).join('') : emptyState('No tasks yet', 'Create your first task with the button above');
}

async function loadAllTasks() {
  let url = '/api/tasks?';
  if (currentFilter !== 'all') url += `status=${currentFilter}&`;
  if (currentPriority) url += `priority=${currentPriority}&`;
  const q = document.getElementById('search-input').value.trim();
  if (q) url += `search=${encodeURIComponent(q)}&`;
  const tasks = await api('GET', url);
  document.getElementById('all-tasks').innerHTML = tasks.length ? tasks.map(renderTask).join('') : emptyState('No tasks found', 'Try adjusting your filters');
}

async function loadOverdue() {
  const tasks = await api('GET', '/api/tasks?dueDate=overdue');
  document.getElementById('overdue-tasks').innerHTML = tasks.length ? tasks.map(renderTask).join('') : emptyState('No overdue tasks! 🎉', 'You\'re all caught up');
}

async function loadCatTasks(catId) {
  const tasks = await api('GET', `/api/tasks?categoryId=${catId}`);
  document.getElementById('cat-tasks-list').innerHTML = tasks.length ? tasks.map(renderTask).join('') : emptyState('No tasks in this category', 'Add a task and assign it here');
}

// ── Render Task ──
function renderTask(t) {
  const cat = categories.find(c => c.id == t.categoryId);
  const today = new Date().toISOString().slice(0, 10);
  const overdue = t.dueDate && t.dueDate < today && t.status === 'active';
  const dueStr = t.dueDate ? formatDate(t.dueDate) : '';

  return `
    <div class="task-card ${t.status === 'completed' ? 'completed' : ''}" id="task-${t.id}">
      <div class="task-check" onclick="toggleTask(${t.id})">${t.status === 'completed' ? '✓' : ''}</div>
      <div class="task-body">
        <div class="task-title">${escHtml(t.title)}</div>
        ${t.description ? `<div class="task-desc">${escHtml(t.description)}</div>` : ''}
        <div class="task-meta">
          <span class="tag tag-${t.priority}">${t.priority}</span>
          ${cat ? `<span class="tag tag-cat" style="background:${cat.color}22;color:${cat.color}">${escHtml(cat.name)}</span>` : ''}
          ${dueStr ? `<span class="due-date ${overdue ? 'overdue' : ''}">${overdue ? '⚠ ' : ''}${dueStr}</span>` : ''}
        </div>
      </div>
      <div class="task-actions">
        <button class="icon-btn" onclick="openEditTask(${t.id})" title="Edit">✎</button>
        <button class="icon-btn del" onclick="deleteTask(${t.id})" title="Delete">✕</button>
      </div>
    </div>
  `;
}

function emptyState(title, sub) {
  return `<div class="empty"><div class="empty-icon">◎</div><div class="empty-title">${title}</div><p>${sub}</p></div>`;
}

// ── Task Actions ──
async function toggleTask(id) {
  await api('PATCH', `/api/tasks/${id}/toggle`);
  toast('Task updated', 'success');
  await refreshCurrentPage();
  await loadStats();
}

async function deleteTask(id) {
  if (!confirm('Delete this task?')) return;
  await api('DELETE', `/api/tasks/${id}`);
  toast('Task deleted');
  await refreshCurrentPage();
  await loadStats();
}

// ── Task Modal ──
function openTaskModal() {
  editingTaskId = null;
  document.getElementById('task-modal-title').textContent = 'New Task';
  document.getElementById('task-title').value = '';
  document.getElementById('task-desc').value = '';
  document.getElementById('task-priority').value = 'medium';
  document.getElementById('task-due').value = '';
  document.getElementById('task-category').value = '';
  document.getElementById('task-modal-error').classList.remove('show');
  document.getElementById('task-modal').classList.add('active');
  setTimeout(() => document.getElementById('task-title').focus(), 100);
}

async function openEditTask(id) {
  const t = await api('GET', `/api/tasks/${id}`);
  editingTaskId = id;
  document.getElementById('task-modal-title').textContent = 'Edit Task';
  document.getElementById('task-title').value = t.title;
  document.getElementById('task-desc').value = t.description || '';
  document.getElementById('task-priority').value = t.priority;
  document.getElementById('task-due').value = t.dueDate || '';
  document.getElementById('task-category').value = t.categoryId || '';
  document.getElementById('task-modal-error').classList.remove('show');
  document.getElementById('task-modal').classList.add('active');
}

function closeTaskModal() { document.getElementById('task-modal').classList.remove('active'); }

async function saveTask() {
  const title = document.getElementById('task-title').value.trim();
  if (!title) { showModalError('task-modal-error', 'Title is required'); return; }
  const body = {
    title,
    description: document.getElementById('task-desc').value.trim(),
    priority: document.getElementById('task-priority').value,
    dueDate: document.getElementById('task-due').value || null,
    categoryId: document.getElementById('task-category').value || null,
  };
  try {
    if (editingTaskId) await api('PUT', `/api/tasks/${editingTaskId}`, body);
    else await api('POST', '/api/tasks', body);
    closeTaskModal();
    toast(editingTaskId ? 'Task updated' : 'Task created', 'success');
    await refreshCurrentPage();
    await loadStats();
  } catch (e) {
    showModalError('task-modal-error', e.message);
  }
}

// ── Category Modal ──
function openCatModal(id) {
  editingCatId = id || null;
  renderColorPicker();
  if (id) {
    const c = categories.find(x => x.id == id);
    document.getElementById('cat-modal-title').textContent = 'Edit Category';
    document.getElementById('cat-name').value = c.name;
    document.getElementById('cat-color').value = c.color;
    setPickerColor(c.color);
  } else {
    document.getElementById('cat-modal-title').textContent = 'New Category';
    document.getElementById('cat-name').value = '';
    document.getElementById('cat-color').value = COLORS[0];
    setPickerColor(COLORS[0]);
  }
  document.getElementById('cat-modal-error').classList.remove('show');
  document.getElementById('cat-modal').classList.add('active');
  setTimeout(() => document.getElementById('cat-name').focus(), 100);
}

function closeCatModal() { document.getElementById('cat-modal').classList.remove('active'); }

function renderColorPicker() {
  const current = document.getElementById('cat-color').value || COLORS[0];
  document.getElementById('color-picker').innerHTML = COLORS.map(c =>
    `<div class="color-opt ${c === current ? 'selected' : ''}" style="background:${c}" onclick="pickColor('${c}')"></div>`
  ).join('');
}

function pickColor(c) {
  document.getElementById('cat-color').value = c;
  setPickerColor(c);
}

function setPickerColor(c) {
  document.querySelectorAll('.color-opt').forEach(el => {
    el.classList.toggle('selected', el.style.background === c || el.style.backgroundColor === hexToRgb(c));
  });
}

function hexToRgb(hex) {
  const r = parseInt(hex.slice(1,3),16), g = parseInt(hex.slice(3,5),16), b = parseInt(hex.slice(5,7),16);
  return `rgb(${r}, ${g}, ${b})`;
}

async function saveCat() {
  const name = document.getElementById('cat-name').value.trim();
  const color = document.getElementById('cat-color').value || COLORS[0];
  if (!name) { showModalError('cat-modal-error', 'Name is required'); return; }
  try {
    if (editingCatId) await api('PUT', `/api/categories/${editingCatId}`, { name, color });
    else await api('POST', '/api/categories', { name, color });
    closeCatModal();
    toast(editingCatId ? 'Category updated' : 'Category created', 'success');
    await loadCategories();
    await loadStats();
  } catch (e) {
    showModalError('cat-modal-error', e.message);
  }
}

async function deleteCat(id) {
  if (!confirm('Delete this category? Tasks will be uncategorized.')) return;
  await api('DELETE', `/api/categories/${id}`);
  toast('Category deleted');
  await loadCategories();
  await loadStats();
  if (currentPage === 'cat-' + id) showPage('tasks');
}

// ── Categories Page ──
function renderCategoriesPage() {
  const el = document.getElementById('categories-grid');
  if (!el) return;
  el.innerHTML = categories.length ? categories.map(c => `
    <div class="cat-card">
      <div class="cat-swatch" style="background:${c.color}"></div>
      <div>
        <div class="cat-name">${escHtml(c.name)}</div>
      </div>
      <div style="margin-left:auto;display:flex;gap:4px">
        <button class="icon-btn" onclick="openCatModal(${c.id})">✎</button>
        <button class="icon-btn del" onclick="deleteCat(${c.id})">✕</button>
      </div>
    </div>
  `).join('') : `<div class="empty"><div class="empty-title">No categories yet</div><p>Create one to organize your tasks</p></div>`;
}

// ── Filters ──
function setFilter(f, el) {
  currentFilter = f;
  document.querySelectorAll('[data-filter]').forEach(x => x.classList.remove('active'));
  el.classList.add('active');
  loadAllTasks();
}

function setPriority(p, el) {
  if (currentPriority === p) {
    currentPriority = '';
    el.classList.remove('active');
  } else {
    currentPriority = p;
    document.querySelectorAll('[data-filter-p]').forEach(x => x.classList.remove('active'));
    el.classList.add('active');
  }
  loadAllTasks();
}

function handleSearch() {
  if (currentPage !== 'tasks') showPage('tasks');
  else loadAllTasks();
}

// ── Sidebar ──
function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('open');
}

// ── Helpers ──
function escHtml(s) { return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

function formatDate(d) {
  const date = new Date(d + 'T00:00:00');
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function showModalError(id, msg) {
  const el = document.getElementById(id);
  el.textContent = msg; el.classList.add('show');
}

function toast(msg, type = '') {
  const c = document.getElementById('toast-container');
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.innerHTML = `${type === 'success' ? '✓' : type === 'error' ? '✕' : '•'} ${msg}`;
  c.appendChild(t);
  setTimeout(() => t.remove(), 3000);
}

// ── Keyboard Shortcuts ──
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    closeTaskModal(); closeCatModal();
  }
  if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
    e.preventDefault();
    document.getElementById('search-input').focus();
  }
});

// Close modals on overlay click
document.getElementById('task-modal').addEventListener('click', e => { if (e.target === e.currentTarget) closeTaskModal(); });
document.getElementById('cat-modal').addEventListener('click', e => { if (e.target === e.currentTarget) closeCatModal(); });

// Color picker sync
document.getElementById('cat-color').addEventListener('input', e => {
  renderColorPicker();
});