const express = require("express");
const fs = require("fs");
const path = require("path");
const Database = require("better-sqlite3");

const app = express();
const PORT = process.env.PORT || 3000;
const STATUSES = ["Available", "Busy", "Away"];

// --- SQLite database: one "members" table, status limited to 3 allowed values ---
const DATA_DIR = path.join(__dirname, "..", "data");
fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new Database(path.join(DATA_DIR, "team.db"));
db.exec(`
  CREATE TABLE IF NOT EXISTS members (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT NOT NULL,
    role       TEXT NOT NULL DEFAULT 'Team member',
    status     TEXT NOT NULL DEFAULT 'Available' CHECK (status IN ('Available', 'Busy', 'Away')),
    updated_at TEXT NOT NULL
  )
`);

const listStmt = db.prepare("SELECT id, name, role, status, updated_at FROM members ORDER BY name COLLATE NOCASE");
const getStmt = db.prepare("SELECT id, name, role, status, updated_at FROM members WHERE id = ?");
const insertStmt = db.prepare("INSERT INTO members (name, role, status, updated_at) VALUES (?, ?, 'Available', ?)");
const statusStmt = db.prepare("UPDATE members SET status = ?, updated_at = ? WHERE id = ?");
const deleteStmt = db.prepare("DELETE FROM members WHERE id = ?");

// Seed a few members the first time the app runs
if (db.prepare("SELECT COUNT(*) AS n FROM members").get().n === 0) {
  const now = new Date().toISOString();
  for (const [name, role] of [["Asha Patel", "Designer"], ["Ben Carter", "Developer"], ["Chen Wei", "Product Manager"], ["Divya Nair", "QA Engineer"], ["Ethan Brooks", "Developer"]]) {
    insertStmt.run(name, role, now);
  }
}

app.use(express.json({ limit: "10kb" }));
app.use(express.static(path.join(__dirname, "..", "public")));

// --- Live updates with Server-Sent Events (SSE) ---
const clients = new Set();
app.get("/api/events", (req, res) => {
  res.set({ "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive", "X-Accel-Buffering": "no" });
  res.flushHeaders();
  res.write("retry: 3000\n\n"); // browser reconnects automatically after 3s if the connection drops
  clients.add(res);
  req.on("close", () => clients.delete(res));
});
function broadcast() {
  const data = JSON.stringify(listStmt.all());
  for (const c of clients) c.write(`event: members\ndata: ${data}\n\n`);
}
setInterval(() => { for (const c of clients) c.write(": ping\n\n"); }, 25000); // keeps the connection open on hosts

// --- REST API ---
app.get("/api/members", (req, res) => res.json(listStmt.all()));

app.post("/api/members", (req, res) => {
  const name = typeof req.body.name === "string" ? req.body.name.trim().replace(/\s+/g, " ") : "";
  const role = (typeof req.body.role === "string" ? req.body.role.trim() : "") || "Team member";
  if (!name) return res.status(400).json({ error: "name is required" });
  if (name.length > 60 || role.length > 60) return res.status(400).json({ error: "name and role must be 60 characters or fewer" });
  const info = insertStmt.run(name, role, new Date().toISOString());
  broadcast();
  res.status(201).json(getStmt.get(info.lastInsertRowid));
});

// PATCH /api/members/:id/status  body: { "status": "Available" | "Busy" | "Away" }
app.patch("/api/members/:id/status", (req, res) => {
  const { status } = req.body;
  if (!STATUSES.includes(status)) return res.status(400).json({ error: `status must be one of: ${STATUSES.join(", ")}` });
  const info = statusStmt.run(status, new Date().toISOString(), Number(req.params.id));
  if (info.changes === 0) return res.status(404).json({ error: "member not found" });
  broadcast();
  res.json(getStmt.get(Number(req.params.id)));
});

app.delete("/api/members/:id", (req, res) => {
  const info = deleteStmt.run(Number(req.params.id));
  if (info.changes === 0) return res.status(404).json({ error: "member not found" });
  broadcast();
  res.json({ deleted: Number(req.params.id) });
});

app.listen(PORT, () => console.log(`Team Availability running on http://localhost:${PORT}`));
