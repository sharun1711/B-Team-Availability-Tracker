# Team Availability Tracker

Live app: https://b-team-availability-tracker.onrender.com

## What it does
A dashboard showing every team member with a status badge (Available, Busy, Away). Click a status button to change it: the change is saved in the database and appears instantly for everyone who has the page open. You can also add and remove members, and filter by status to see who is free.

## Database schema (SQLite)
```
members
  id          INTEGER PRIMARY KEY AUTOINCREMENT
  name        TEXT NOT NULL
  role        TEXT NOT NULL DEFAULT 'Team member'
  status      TEXT NOT NULL DEFAULT 'Available'  CHECK (status IN ('Available','Busy','Away'))
  updated_at  TEXT NOT NULL
```

## API
```
GET     /api/members               list all members
POST    /api/members               body: { "name": "...", "role": "..." }
PATCH   /api/members/:id/status    body: { "status": "Available" | "Busy" | "Away" }
DELETE  /api/members/:id           remove a member
GET     /api/events                live stream (Server-Sent Events)
```

## How live updates work
The page opens a Server-Sent Events connection to `/api/events`. Whenever any member is added, changed or removed, the server pushes the updated list to every open page. If the connection drops, the browser reconnects automatically and the "Live" badge shows the connection state.

## Project structure
```
server/   Express app and database (index.js)
public/   Frontend (index.html, style.css, app.js)
data/     team.db (created automatically on first run)
```

## Run it on your computer
```
npm install
npm start
```
Open http://localhost:3000 (open it in two tabs to see live updates).

## Notes
On free hosting the disk can reset on redeploy, so changes may be cleared and the sample team re-created.
