const path = require("path");
const express = require("express");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const Database = require("better-sqlite3");

const PORT = process.env.PORT || 3000;
const CATEGORIES = ["Food", "Transport", "Study", "Bills", "Shopping", "Other"];

// ---------- Database ----------
const db = new Database(process.env.DB_PATH || path.join(__dirname, "expenses.db"));
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS expenses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    amount REAL NOT NULL CHECK (amount > 0),
    category TEXT NOT NULL,
    date TEXT NOT NULL
  );
`);

// ---------- App ----------
const app = express();
app.use(express.json({ limit: "10kb" }));
app.use(
  session({
    secret: process.env.SESSION_SECRET || require("crypto").randomBytes(32).toString("hex"),
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: "lax", maxAge: 1000 * 60 * 60 * 24 * 7 },
  })
);
app.use(express.static(path.join(__dirname, "public")));

const requireLogin = (req, res, next) =>
  req.session.userId ? next() : res.status(401).json({ error: "Please log in." });

// Very small login rate limit (per IP, in memory)
const attempts = new Map();
function limited(req) {
  const now = Date.now();
  const list = (attempts.get(req.ip) || []).filter((t) => now - t < 15 * 60 * 1000);
  attempts.set(req.ip, list);
  return list.length >= 10;
}
const recordFail = (req) => attempts.get(req.ip).push(Date.now());

// ---------- Auth ----------
app.post("/api/register", (req, res) => {
  const username = String(req.body.username || "").trim();
  const password = String(req.body.password || "");
  if (!/^[A-Za-z0-9_]{3,20}$/.test(username))
    return res.status(400).json({ error: "Username must be 3-20 letters, numbers or underscores." });
  if (password.length < 6 || password.length > 100)
    return res.status(400).json({ error: "Password must be at least 6 characters." });
  if (db.prepare("SELECT 1 FROM users WHERE username = ?").get(username))
    return res.status(409).json({ error: "That username is already taken." });

  const hash = bcrypt.hashSync(password, 10);
  const info = db.prepare("INSERT INTO users (username, password_hash) VALUES (?, ?)").run(username, hash);
  req.session.regenerate((err) => {
    if (err) return res.status(500).json({ error: "Session error." });
    req.session.userId = info.lastInsertRowid;
    req.session.username = username;
    res.json({ username });
  });
});

app.post("/api/login", (req, res) => {
  if (limited(req)) return res.status(429).json({ error: "Too many attempts. Try again later." });
  const username = String(req.body.username || "").trim();
  const password = String(req.body.password || "");
  const user = db.prepare("SELECT * FROM users WHERE username = ?").get(username);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    recordFail(req);
    return res.status(401).json({ error: "Wrong username or password." });
  }
  req.session.regenerate((err) => {
    if (err) return res.status(500).json({ error: "Session error." });
    req.session.userId = user.id;
    req.session.username = user.username;
    res.json({ username: user.username });
  });
});

app.post("/api/logout", (req, res) => req.session.destroy(() => res.json({ ok: true })));

app.get("/api/me", (req, res) =>
  req.session.userId ? res.json({ username: req.session.username }) : res.status(401).json({ error: "Not logged in." })
);

// ---------- Expenses (always scoped to the logged-in user) ----------
app.get("/api/expenses", requireLogin, (req, res) => {
  res.json(
    db
      .prepare("SELECT id, title, amount, category, date FROM expenses WHERE user_id = ? ORDER BY date DESC, id DESC")
      .all(req.session.userId)
  );
});

app.post("/api/expenses", requireLogin, (req, res) => {
  const title = String(req.body.title || "").trim().slice(0, 60);
  const amount = Number(req.body.amount);
  const category = String(req.body.category || "");
  const date = String(req.body.date || "");
  if (!title) return res.status(400).json({ error: "Please enter a title." });
  if (!(amount > 0) || amount > 1e9) return res.status(400).json({ error: "Amount must be greater than 0." });
  if (!CATEGORIES.includes(category)) return res.status(400).json({ error: "Invalid category." });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ error: "Invalid date." });
  const info = db
    .prepare("INSERT INTO expenses (user_id, title, amount, category, date) VALUES (?, ?, ?, ?, ?)")
    .run(req.session.userId, title, amount, category, date);
  res.status(201).json({ id: info.lastInsertRowid, title, amount, category, date });
});

app.delete("/api/expenses/:id", requireLogin, (req, res) => {
  const info = db.prepare("DELETE FROM expenses WHERE id = ? AND user_id = ?").run(Number(req.params.id), req.session.userId);
  info.changes ? res.json({ ok: true }) : res.status(404).json({ error: "Expense not found." });
});

if (require.main === module) {
  app.listen(PORT, () => console.log(`Expense Tracker running at http://localhost:${PORT}`));
}
module.exports = app;
