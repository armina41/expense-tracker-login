# Expense Tracker (with Login and Database)

A full-stack expense tracker. Each user creates an account, logs in, and sees only their own expenses, which are stored in a SQLite database.

## Features
- Register and log in (passwords are hashed with bcrypt)
- Add, view, filter and delete expenses
- Total, expense count and a colour-coded spending breakdown by category
- Every user's data is private to their own account
- Input validation on both the browser and the server
- Works on phone and desktop

## Built with
- Frontend: HTML, CSS, JavaScript
- Backend: Node.js, Express, express-session
- Database: SQLite (better-sqlite3)

## How to run
1. Install Node.js (version 18 or newer) from https://nodejs.org
2. Open a terminal in this folder and run:

```bash
npm install
npm start
```

3. Open http://localhost:3000 in your browser.

The database file `expenses.db` is created automatically on first run.

## Run the tests
```bash
npm test
```

## Project structure
```
server.js        API, login and database code
public/index.html  The web page (login + tracker)
test.js          API tests
```

## Limitations
- Sessions are kept in memory, so everyone is logged out when the server restarts.
- For real deployment, set the `SESSION_SECRET` environment variable and serve over HTTPS.
- This app needs a Node.js server, so it cannot run on GitHub Pages.
