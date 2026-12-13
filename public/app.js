const STATUSES = ["Available", "Busy", "Away"];
const membersEl = document.getElementById("members");
const summaryEl = document.getElementById("summary");
const filtersEl = document.getElementById("filters");
const statusEl = document.getElementById("status");
const liveEl = document.getElementById("live");
let members = [];
let filter = "All";

function setStatus(msg, isError = false) {
  statusEl.textContent = msg;
  statusEl.classList.toggle("error", isError);
}

async function api(url, options) {
  let res;
  try { res = await fetch(url, options); }
  catch { throw new Error("Cannot reach the server. Please try again."); }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
  return body;
}

function make(tag, props = {}, kids = []) {
  const node = Object.assign(document.createElement(tag), props);
  for (const k of kids) node.append(k);
  return node;
}

function timeAgo(iso) {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso)) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

function initials(name) {
  const p = name.split(" ").filter(Boolean);
  return ((p[0]?.[0] || "?") + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase();
}

function render() {
  // summary counts
  summaryEl.innerHTML = "";
  for (const s of STATUSES) {
    const n = members.filter((m) => m.status === s).length;
    summaryEl.append(make("div", { className: `stat ${s.toLowerCase()}` }, [make("strong", { textContent: n }), make("span", { textContent: s })]));
  }
  // filter buttons
  filtersEl.innerHTML = "";
  for (const f of ["All", ...STATUSES]) {
    const b = make("button", { textContent: f, className: "filter" + (f === filter ? " active" : "") });
    b.addEventListener("click", () => { filter = f; render(); });
    filtersEl.append(b);
  }
  // member cards
  membersEl.innerHTML = "";
  const shown = members.filter((m) => filter === "All" || m.status === filter);
  if (!shown.length) membersEl.append(make("p", { className: "empty", textContent: members.length ? `Nobody is ${filter.toLowerCase()} right now.` : "No team members yet. Add one below." }));
  for (const m of shown) {
    const buttons = STATUSES.map((s) => {
      const b = make("button", { textContent: s, className: `toggle ${s.toLowerCase()}` + (m.status === s ? " selected" : "") });
      b.setAttribute("aria-pressed", String(m.status === s));
      b.addEventListener("click", () => setMemberStatus(m.id, s));
      return b;
    });
    const del = make("button", { textContent: "Remove", className: "remove" });
    del.addEventListener("click", () => removeMember(m));
    membersEl.append(make("article", { className: `card ${m.status.toLowerCase()}` }, [
      make("div", { className: "top" }, [
        make("div", { className: "avatar", textContent: initials(m.name) }),
        make("div", { className: "who" }, [make("h3", { textContent: m.name }), make("p", { className: "role", textContent: m.role })]),
        make("span", { className: `badge ${m.status.toLowerCase()}`, textContent: m.status }),
      ]),
      make("div", { className: "toggles" }, buttons),
      make("div", { className: "foot" }, [make("small", { textContent: `Updated ${timeAgo(m.updated_at)}` }), del]),
    ]));
  }
}

async function loadMembers() {
  try { members = await api("/api/members"); render(); setStatus(""); }
  catch (err) { setStatus(err.message, true); }
}

async function setMemberStatus(id, status) {
  const m = members.find((x) => x.id === id);
  if (!m || m.status === status) return;
  const previous = m.status;
  m.status = status; m.updated_at = new Date().toISOString(); // show the change instantly
  render();
  try { await api(`/api/members/${id}/status`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) }); setStatus(""); }
  catch (err) { m.status = previous; render(); setStatus("Status not saved: " + err.message, true); }
}

async function removeMember(m) {
  if (!confirm(`Remove ${m.name} from the team?`)) return;
  try { await api(`/api/members/${m.id}`, { method: "DELETE" }); } catch (err) { setStatus(err.message, true); }
}

document.getElementById("add-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = document.getElementById("add-name");
  const role = document.getElementById("add-role");
  try {
    await api("/api/members", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: name.value, role: role.value }) });
    name.value = ""; role.value = "";
  } catch (err) { setStatus(err.message, true); }
});

// Live updates: the server pushes the full list whenever anyone changes anything.
function connectLive() {
  const source = new EventSource("/api/events");
  source.addEventListener("open", () => { liveEl.textContent = "● Live"; liveEl.className = "live on"; loadMembers(); });
  source.addEventListener("members", (e) => { members = JSON.parse(e.data); render(); });
  source.addEventListener("error", () => { liveEl.textContent = "Reconnecting..."; liveEl.className = "live off"; });
}

loadMembers();
connectLive();
setInterval(render, 30000); // refresh the "updated x min ago" text
