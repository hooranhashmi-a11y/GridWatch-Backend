require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const pool = require('./db');

const app = express();
const STATUSES = ['Power On', 'Outage', 'Low Voltage'];
const BACKUPS = ['inverter', 'solar', 'power bank', 'generator', 'none'];

const allowed = [
  process.env.FRONTEND_URL,
  'http://127.0.0.1:5500',
  'http://localhost:5500',
].filter(Boolean);
app.use(cors({ origin: (origin, cb) => (!origin || allowed.includes(origin) ? cb(null, true) : cb(new Error('Not allowed by CORS'))) }));
app.use(express.json());

// ---------- helpers ----------
const wrap = (fn) => (req, res) => fn(req, res).catch((e) => { console.error(e); res.status(500).json({ error: 'Server error' }); });
const clean = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const safeUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, city: u.city, area: u.area, backup_setup: u.backup_setup });
const sign = (u) => jwt.sign({ id: u.id, role: u.role }, process.env.JWT_SECRET, { expiresIn: '7d' });

function auth(required = true) {
  return (req, res, next) => {
    const h = req.headers.authorization || '';
    const token = h.startsWith('Bearer ') ? h.slice(7) : null;
    if (!token) return required ? res.status(401).json({ error: 'Please log in first' }) : next();
    try { req.user = jwt.verify(token, process.env.JWT_SECRET); next(); }
    catch { res.status(401).json({ error: 'Session expired, please log in again' }); }
  };
}
const adminOnly = (req, res, next) => (req.user && req.user.role === 'admin' ? next() : res.status(403).json({ error: 'Admins only' }));

app.get('/', (req, res) => res.send('GridWatch GH API is running'));

// ---------- accounts ----------
app.post('/api/auth/register', wrap(async (req, res) => {
  const name = clean(req.body.name, 100), email = clean(req.body.email, 150).toLowerCase(), password = req.body.password || '';
  const city = clean(req.body.city, 100), area = clean(req.body.area, 100);
  const backup = BACKUPS.includes(req.body.backup_setup) ? req.body.backup_setup : 'none';
  if (!name || !/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: 'Enter your name and a valid email' });
  if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
  const exists = await pool.query('SELECT 1 FROM users WHERE email=$1', [email]);
  if (exists.rowCount) return res.status(409).json({ error: 'That email is already registered' });
  const hash = await bcrypt.hash(password, 10);
  const { rows } = await pool.query(
    'INSERT INTO users (name,email,password_hash,city,area,backup_setup) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *',
    [name, email, hash, city, area, backup]);
  res.status(201).json({ token: sign(rows[0]), user: safeUser(rows[0]) });
}));

app.post('/api/auth/login', wrap(async (req, res) => {
  const email = clean(req.body.email, 150).toLowerCase();
  const { rows } = await pool.query('SELECT * FROM users WHERE email=$1', [email]);
  if (!rows.length || !(await bcrypt.compare(req.body.password || '', rows[0].password_hash)))
    return res.status(401).json({ error: 'Wrong email or password' });
  res.json({ token: sign(rows[0]), user: safeUser(rows[0]) });
}));

app.get('/api/me', auth(), wrap(async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM users WHERE id=$1', [req.user.id]);
  if (!rows.length) return res.status(404).json({ error: 'User not found' });
  res.json(safeUser(rows[0]));
}));

app.put('/api/me', auth(), wrap(async (req, res) => {
  const name = clean(req.body.name, 100);
  if (!name) return res.status(400).json({ error: 'Name is required' });
  const backup = BACKUPS.includes(req.body.backup_setup) ? req.body.backup_setup : 'none';
  const { rows } = await pool.query(
    'UPDATE users SET name=$1, city=$2, area=$3, backup_setup=$4 WHERE id=$5 RETURNING *',
    [name, clean(req.body.city, 100), clean(req.body.area, 100), backup, req.user.id]);
  res.json(safeUser(rows[0]));
}));

// ---------- outage & power status feed ----------
app.get('/api/reports', auth(false), wrap(async (req, res) => {
  const params = [req.user ? req.user.id : null];
  const where = [];
  if (req.query.area) { params.push(`%${clean(req.query.area, 100)}%`); where.push(`r.area ILIKE $${params.length}`); }
  if (STATUSES.includes(req.query.status)) { params.push(req.query.status); where.push(`r.status = $${params.length}`); }
  const hours = parseInt(req.query.hours, 10);
  if (hours > 0) { params.push(hours); where.push(`r.created_at > NOW() - ($${params.length}::int * INTERVAL '1 hour')`); }
  if (req.query.mine === '1' && req.user) { params.push(req.user.id); where.push(`r.user_id = $${params.length}`); }
  const order = req.query.sort === 'confirmed' ? 'confirmations DESC, r.created_at DESC' : 'r.created_at DESC';
  if (req.query.following === '1' && req.user) where.push('LOWER(r.area) IN (SELECT area FROM follows WHERE user_id = $1)');
  const { rows } = await pool.query(
    `SELECT r.id, r.user_id, r.area, r.status, r.notes, r.est_duration, r.verified, r.resolved, r.created_at, u.name AS reporter,
       (SELECT COUNT(*) FROM comments m WHERE m.report_id = r.id)::int AS comment_count,
       (SELECT COUNT(*) FROM confirmations c WHERE c.report_id = r.id)::int AS confirmations,
       EXISTS (SELECT 1 FROM confirmations c WHERE c.report_id = r.id AND c.user_id = $1) AS confirmed_by_me
     FROM reports r LEFT JOIN users u ON u.id = r.user_id
     ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY ${order} LIMIT 100`, params);
  res.json(rows);
}));

app.post('/api/reports', auth(), wrap(async (req, res) => {
  const area = clean(req.body.area, 100);
  if (!area) return res.status(400).json({ error: 'Area is required' });
  if (!STATUSES.includes(req.body.status)) return res.status(400).json({ error: 'Choose a valid status' });
  const { rows } = await pool.query(
    'INSERT INTO reports (user_id, area, status, notes, est_duration) VALUES ($1,$2,$3,$4,$5) RETURNING *',
    [req.user.id, area, req.body.status, clean(req.body.notes, 500), clean(req.body.est_duration, 60)]);
  res.status(201).json(rows[0]);
}));

// confirm / un-confirm a recent report (toggle)
app.post('/api/reports/:id/confirm', auth(), wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const r = await pool.query(`SELECT 1 FROM reports WHERE id=$1 AND created_at > NOW() - INTERVAL '24 hours'`, [id]);
  if (!r.rowCount) return res.status(400).json({ error: 'Only reports from the last 24 hours can be confirmed' });
  const ins = await pool.query('INSERT INTO confirmations (report_id, user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [id, req.user.id]);
  if (!ins.rowCount) await pool.query('DELETE FROM confirmations WHERE report_id=$1 AND user_id=$2', [id, req.user.id]);
  const { rows } = await pool.query('SELECT COUNT(*)::int AS n FROM confirmations WHERE report_id=$1', [id]);
  res.json({ confirmations: rows[0].n, confirmed_by_me: !!ins.rowCount });
}));

app.delete('/api/reports/:id', auth(), wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { rows } = await pool.query('SELECT user_id FROM reports WHERE id=$1', [id]);
  if (!rows.length) return res.status(404).json({ error: 'Report not found' });
  if (req.user.role !== 'admin' && rows[0].user_id !== req.user.id) return res.status(403).json({ error: 'You can only remove your own reports' });
  await pool.query('DELETE FROM reports WHERE id=$1', [id]);
  res.json({ ok: true });
}));

app.patch('/api/reports/:id/verify', auth(), adminOnly, wrap(async (req, res) => {
  const { rowCount } = await pool.query('UPDATE reports SET verified = TRUE WHERE id=$1', [parseInt(req.params.id, 10)]);
  if (!rowCount) return res.status(404).json({ error: 'Report not found' });
  res.json({ ok: true });
}));

// summary of the last 24 hours for one area
app.get('/api/summary', wrap(async (req, res) => {
  const area = clean(req.query.area, 100);
  if (!area) return res.status(400).json({ error: 'Choose an area' });
  const like = `%${area}%`;
  const counts = await pool.query(
    `SELECT status, COUNT(*)::int AS count FROM reports
     WHERE area ILIKE $1 AND created_at > NOW() - INTERVAL '24 hours' GROUP BY status`, [like]);
  const latest = await pool.query('SELECT area, status, notes, est_duration, verified, created_at FROM reports WHERE area ILIKE $1 ORDER BY created_at DESC LIMIT 1', [like]);
  const byStatus = { 'Power On': 0, Outage: 0, 'Low Voltage': 0 };
  counts.rows.forEach((c) => { byStatus[c.status] = c.count; });
  res.json({ area, total: Object.values(byStatus).reduce((a, b) => a + b, 0), byStatus, latest: latest.rows[0] || null });
}));

// ---------- tips & bookmarks ----------
app.get('/api/tips', auth(false), wrap(async (req, res) => {
  const params = [req.user ? req.user.id : null];
  const where = [];
  if (req.query.category) { params.push(clean(req.query.category, 50)); where.push(`t.category = $${params.length}`); }
  if (req.query.q) { params.push(`%${clean(req.query.q, 100)}%`); where.push(`(t.title ILIKE $${params.length} OR t.content ILIKE $${params.length})`); }
  const { rows } = await pool.query(
    `SELECT t.*, EXISTS (SELECT 1 FROM bookmarks b WHERE b.tip_id = t.id AND b.user_id = $1) AS bookmarked
     FROM tips t ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY t.category, t.title`, params);
  res.json(rows);
}));

app.post('/api/tips/:id/bookmark', auth(), wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const ins = await pool.query('INSERT INTO bookmarks (user_id, tip_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [req.user.id, id]);
  if (!ins.rowCount) await pool.query('DELETE FROM bookmarks WHERE user_id=$1 AND tip_id=$2', [req.user.id, id]);
  res.json({ bookmarked: !!ins.rowCount });
}));

// ---------- official advisories ----------
app.get('/api/advisories', wrap(async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM advisories ORDER BY updated_at DESC');
  res.json(rows);
}));

app.post('/api/advisories', auth(), adminOnly, wrap(async (req, res) => {
  const title = clean(req.body.title, 150), body = clean(req.body.body, 2000);
  if (!title || !body) return res.status(400).json({ error: 'Title and message are required' });
  const { rows } = await pool.query('INSERT INTO advisories (title, body, created_by) VALUES ($1,$2,$3) RETURNING *', [title, body, req.user.id]);
  res.status(201).json(rows[0]);
}));

app.put('/api/advisories/:id', auth(), adminOnly, wrap(async (req, res) => {
  const title = clean(req.body.title, 150), body = clean(req.body.body, 2000);
  if (!title || !body) return res.status(400).json({ error: 'Title and message are required' });
  const { rows } = await pool.query('UPDATE advisories SET title=$1, body=$2, updated_at=NOW() WHERE id=$3 RETURNING *', [title, body, parseInt(req.params.id, 10)]);
  if (!rows.length) return res.status(404).json({ error: 'Advisory not found' });
  res.json(rows[0]);
}));

app.delete('/api/advisories/:id', auth(), adminOnly, wrap(async (req, res) => {
  await pool.query('DELETE FROM advisories WHERE id=$1', [parseInt(req.params.id, 10)]);
  res.json({ ok: true });
}));

// ---------- admin metrics ----------
app.get('/api/admin/stats', auth(), adminOnly, wrap(async (req, res) => {
  const [reports, users, areas] = await Promise.all([
    pool.query('SELECT COUNT(*)::int AS n FROM reports'),
    pool.query('SELECT COUNT(*)::int AS n FROM users'),
    pool.query(`SELECT COUNT(DISTINCT LOWER(area))::int AS n FROM reports WHERE status='Outage' AND created_at > NOW() - INTERVAL '12 hours'`),
  ]);
  res.json({ total_reports: reports.rows[0].n, registered_users: users.rows[0].n, active_outage_areas: areas.rows[0].n });
}));

app.get('/api/admin/areas', auth(), adminOnly, wrap(async (req, res) => {
  const { rows } = await pool.query(
    'SELECT INITCAP(LOWER(area)) AS area, COUNT(*)::int AS count FROM reports GROUP BY INITCAP(LOWER(area)) ORDER BY count DESC LIMIT 8');
  res.json(rows);
}));
// ---------- resolve ----------
app.patch('/api/reports/:id/resolve', auth(), wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { rows } = await pool.query('SELECT user_id FROM reports WHERE id=$1', [id]);
  if (!rows.length) return res.status(404).json({ error: 'Report not found' });
  if (req.user.role !== 'admin' && rows[0].user_id !== req.user.id) return res.status(403).json({ error: 'Only the poster or an admin can do that' });
  const r = await pool.query('UPDATE reports SET resolved = NOT resolved WHERE id=$1 RETURNING resolved', [id]);
  res.json({ resolved: r.rows[0].resolved });
}));

// ---------- follow areas ----------
app.get('/api/follows', auth(), wrap(async (req, res) => {
  const { rows } = await pool.query('SELECT area FROM follows WHERE user_id=$1 ORDER BY area', [req.user.id]);
  res.json(rows.map((r) => r.area));
}));

app.post('/api/follows', auth(), wrap(async (req, res) => {
  const area = clean(req.body.area, 100).toLowerCase();
  if (!area) return res.status(400).json({ error: 'Enter an area to follow' });
  await pool.query('INSERT INTO follows (user_id, area) VALUES ($1,$2) ON CONFLICT DO NOTHING', [req.user.id, area]);
  res.status(201).json({ area });
}));

app.delete('/api/follows/:area', auth(), wrap(async (req, res) => {
  await pool.query('DELETE FROM follows WHERE user_id=$1 AND area=$2', [req.user.id, req.params.area.toLowerCase()]);
  res.json({ ok: true });
}));

// ---------- comments ----------
app.get('/api/reports/:id/comments', wrap(async (req, res) => {
  const { rows } = await pool.query(
    `SELECT c.id, c.user_id, c.body, c.created_at, u.name AS author
     FROM comments c LEFT JOIN users u ON u.id = c.user_id
     WHERE c.report_id=$1 ORDER BY c.created_at`, [parseInt(req.params.id, 10)]);
  res.json(rows);
}));

app.post('/api/reports/:id/comments', auth(), wrap(async (req, res) => {
  const body = clean(req.body.body, 500);
  if (!body) return res.status(400).json({ error: 'Write a comment first' });
  const id = parseInt(req.params.id, 10);
  if (!(await pool.query('SELECT 1 FROM reports WHERE id=$1', [id])).rowCount) return res.status(404).json({ error: 'Report not found' });
  const { rows } = await pool.query('INSERT INTO comments (report_id, user_id, body) VALUES ($1,$2,$3) RETURNING id', [id, req.user.id, body]);
  res.status(201).json(rows[0]);
}));

app.delete('/api/comments/:id', auth(), wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { rows } = await pool.query('SELECT user_id FROM comments WHERE id=$1', [id]);
  if (!rows.length) return res.status(404).json({ error: 'Comment not found' });
  if (req.user.role !== 'admin' && rows[0].user_id !== req.user.id) return res.status(403).json({ error: 'You can only delete your own comments' });
  await pool.query('DELETE FROM comments WHERE id=$1', [id]);
  res.json({ ok: true });
}));
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`GridWatch API listening on port ${PORT}`));
