const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());

// serve frontend
app.use(express.static(path.join(__dirname, 'Ramos')));

app.get('/',  (req, res) => {
    res.sendFile(path.join(__dirname, 'Ramos', 'index.html'))
});

// ─────────────────────────────
// In-memory database
// ─────────────────────────────
let users = [];
let tasks = [];
let categories = [];
let sessions = {};
let nextId = { user: 1, task: 1, category: 1 };

// ─────────────────────────────
// Seed Data
// ─────────────────────────────
(function seed() {
  users.push({
    id: nextId.user++,
    name: 'Alex Rivera',
    username: 'alex_r',
    password: '1234',
    createdAt: new Date().toISOString(),
  });

  categories = [
    { id: nextId.category++, userId: 1, name: 'Backend', color: '#2563eb' },
    { id: nextId.category++, userId: 1, name: 'DevOps', color: '#16a34a' },
    {
      id: nextId.category++,
      userId: 1,
      name: 'Documentation',
      color: '#d97706',
    },
  ];

  tasks = [
    {
      id: nextId.task++,
      userId: 1,
      categoryId: 1,
      title: 'Set up Node.js project structure',
      description: 'Initialize express app with folder structure',
      priority: 'high',
      status: 'active',
      dueDate: '2025-05-20',
      createdAt: new Date().toISOString(),
    },
    {
      id: nextId.task++,
      userId: 1,
      categoryId: 2,
      title: 'Deploy backend to Render',
      description: 'Configure environment variables',
      priority: 'medium',
      status: 'active',
      dueDate: '2025-05-22',
      createdAt: new Date().toISOString(),
    },
    {
      id: nextId.task++,
      userId: 1,
      categoryId: 3,
      title: 'Write API documentation',
      description: 'Postman collection + README',
      priority: 'low',
      status: 'completed',
      dueDate: '2025-05-25',
      createdAt: new Date().toISOString(),
    },
  ];
})();

// ─────────────────────────────
// Helpers
// ─────────────────────────────
const tokenGen = () => Math.random().toString(36).substring(2);

const safeUser = (u) => {
  const { password, ...safe } = u;
  return safe;
};

const auth = (req, res, next) => {
  const t = req.headers.authorization;
  if (!t || !sessions[t])
    return res.status(401).json({ error: 'Unauthorized' });
  req.userId = sessions[t];
  next();
};

// ─────────────────────────────
// AUTH
// ─────────────────────────────
app.post('/api/register', (req, res) => {
  const { name, username, password } = req.body;

  if (!name || !username || !password)
    return res.status(400).json({ error: 'Missing fields' });

  if (users.find((u) => u.username === username))
    return res.status(409).json({ error: 'Username taken' });

  const user = {
    id: nextId.user++,
    name,
    username,
    password,
    createdAt: new Date().toISOString(),
  };

  users.push(user);
  const token = tokenGen();
  sessions[token] = user.id;

  res.json({ token, user: safeUser(user) });
});

app.post('/api/login', (req, res) => {
  const { username, password } = req.body;

  const user = users.find(
    (u) => u.username === username && u.password === password
  );

  if (!user) return res.status(401).json({ error: 'Invalid login' });

  const token = tokenGen();
  sessions[token] = user.id;

  res.json({ token, user: safeUser(user) });
});

app.post('/api/logout', auth, (req, res) => {
  delete sessions[req.headers.authorization];
  res.json({ message: 'Logged out' });
});

app.get('/api/me', auth, (req, res) => {
  const user = users.find((u) => u.id === req.userId);
  res.json(safeUser(user));
});

// ─────────────────────────────
// CATEGORIES
// ─────────────────────────────
app.get('/api/categories', auth, (req, res) => {
  const mine = categories.filter((c) => c.userId === req.userId);
  res.json(mine);
});

app.post('/api/categories', auth, (req, res) => {
  const { name, color } = req.body;

  if (!name) return res.status(400).json({ error: 'Name is required' });

  const exists = categories.find(
    (c) =>
      c.userId === req.userId && c.name.toLowerCase() === name.toLowerCase()
  );
  if (exists) return res.status(409).json({ error: 'Category already exists' });

  const category = {
    id: nextId.category++,
    userId: req.userId,
    name,
    color: color || '#2563eb',
  };

  categories.push(category);
  res.status(201).json(category);
});

app.put('/api/categories/:id', auth, (req, res) => {
  const category = categories.find(
    (c) => c.id == req.params.id && c.userId === req.userId
  );

  if (!category) return res.status(404).json({ error: 'Category not found' });

  if (req.body.name) category.name = req.body.name;
  if (req.body.color) category.color = req.body.color;

  res.json(category);
});

app.delete('/api/categories/:id', auth, (req, res) => {
  const idx = categories.findIndex(
    (c) => c.id == req.params.id && c.userId === req.userId
  );

  if (idx === -1) return res.status(404).json({ error: 'Category not found' });

  categories.splice(idx, 1);

  // unlink tasks that belonged to this category
  tasks.forEach((t) => {
    if (t.categoryId == req.params.id) t.categoryId = null;
  });

  res.json({ message: 'Category deleted. Tasks have been uncategorized.' });
});

// ─────────────────────────────
// TASKS
// ─────────────────────────────

// GET /api/tasks — list with optional filters
// Query params: status, priority, categoryId, search, dueDate (today|overdue)
app.get('/api/tasks', auth, (req, res) => {
  const { status, priority, categoryId, search, dueDate } = req.query;

  let result = tasks.filter((t) => t.userId === req.userId);

  if (status) result = result.filter((t) => t.status === status);
  if (priority) result = result.filter((t) => t.priority === priority);
  if (categoryId) result = result.filter((t) => t.categoryId == categoryId);

  if (dueDate === 'today') {
    const today = new Date().toISOString().slice(0, 10);
    result = result.filter((t) => t.dueDate === today);
  } else if (dueDate === 'overdue') {
    const today = new Date().toISOString().slice(0, 10);
    result = result.filter(
      (t) => t.dueDate && t.dueDate < today && t.status === 'active'
    );
  }

  if (search) {
    const q = search.toLowerCase();
    result = result.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        (t.description && t.description.toLowerCase().includes(q))
    );
  }

  res.json(result);
});

// GET /api/tasks/stats — summary numbers
app.get('/api/tasks/stats', auth, (req, res) => {
  const mine = tasks.filter((t) => t.userId === req.userId);
  const today = new Date().toISOString().slice(0, 10);

  const total = mine.length;
  const active = mine.filter((t) => t.status === 'active').length;
  const completed = mine.filter((t) => t.status === 'completed').length;
  const overdue = mine.filter(
    (t) => t.dueDate && t.dueDate < today && t.status === 'active'
  ).length;

  res.json({ total, active, completed, overdue });
});

// GET /api/tasks/:id — single task
app.get('/api/tasks/:id', auth, (req, res) => {
  const task = tasks.find(
    (t) => t.id == req.params.id && t.userId === req.userId
  );
  if (!task) return res.status(404).json({ error: 'Task not found' });
  res.json(task);
});

// POST /api/tasks — create
app.post('/api/tasks', auth, (req, res) => {
  const { title, description, priority, dueDate, categoryId } = req.body;

  if (!title) return res.status(400).json({ error: 'Title is required' });

  const task = {
    id: nextId.task++,
    userId: req.userId,
    categoryId: categoryId || null,
    title,
    description: description || '',
    priority: priority || 'medium',
    status: 'active',
    dueDate: dueDate || null,
    createdAt: new Date().toISOString(),
  };

  tasks.unshift(task);
  res.status(201).json(task);
});

// PUT /api/tasks/:id — update
app.put('/api/tasks/:id', auth, (req, res) => {
  const task = tasks.find(
    (t) => t.id == req.params.id && t.userId === req.userId
  );
  if (!task) return res.status(404).json({ error: 'Task not found' });

  const allowed = [
    'title',
    'description',
    'priority',
    'status',
    'dueDate',
    'categoryId',
  ];
  allowed.forEach((field) => {
    if (req.body[field] !== undefined) task[field] = req.body[field];
  });

  res.json(task);
});

// DELETE /api/tasks/:id — delete
app.delete('/api/tasks/:id', auth, (req, res) => {
  const idx = tasks.findIndex(
    (t) => t.id == req.params.id && t.userId === req.userId
  );
  if (idx === -1) return res.status(404).json({ error: 'Task not found' });

  tasks.splice(idx, 1);
  res.json({ message: 'Task deleted' });
});

// PATCH /api/tasks/:id/toggle — flip active <-> completed
app.patch('/api/tasks/:id/toggle', auth, (req, res) => {
  const task = tasks.find(
    (t) => t.id == req.params.id && t.userId === req.userId
  );
  if (!task) return res.status(404).json({ error: 'Task not found' });

  task.status = task.status === 'active' ? 'completed' : 'active';
  res.json(task);
});

// ─────────────────────────────
// START SERVER
// ─────────────────────────────
app.listen(PORT, () => {
  console.log(`✅ TaskFlow running → http://localhost:${PORT}`);
});
