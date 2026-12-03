// Quick API test: node test.js  (starts the app on a random port with a temporary database)
const http = require("http");
const dbFile = require("path").join(require("os").tmpdir(), "test-expenses-" + Date.now() + ".db");
process.env.DB_PATH = dbFile;
const app = require("./server.js");
const srv = http.createServer(app).listen(0, async () => {
  const base = "http://127.0.0.1:" + srv.address().port;
  const jar = {};
  const call = async (who, m, u, b) => {
    const r = await fetch(base + u, { method: m, headers: { "Content-Type": "application/json", cookie: jar[who] || "" }, body: b ? JSON.stringify(b) : undefined });
    const c = r.headers.get("set-cookie"); if (c) jar[who] = c.split(";")[0];
    return [r.status, await r.json().catch(() => ({}))];
  };
  const log = (n, v) => console.log(n.padEnd(34), JSON.stringify(v));
  log("expenses w/o login", (await call("a", "GET", "/api/expenses"))[0]);
  log("register short pw", (await call("a", "POST", "/api/register", { username: "ali", password: "123" }))[0]);
  log("register ali", (await call("a", "POST", "/api/register", { username: "ali", password: "secret1" }))[0]);
  log("register ALI duplicate", (await call("b", "POST", "/api/register", { username: "ALI", password: "secret1" }))[0]);
  log("add expense", (await call("a", "POST", "/api/expenses", { title: "Lunch", amount: 120.5, category: "Food", date: "2026-12-03" }))[0]);
  log("add bad amount", (await call("a", "POST", "/api/expenses", { title: "x", amount: 0, category: "Food", date: "2026-12-03" }))[0]);
  log("add bad category", (await call("a", "POST", "/api/expenses", { title: "x", amount: 5, category: "Hack", date: "2026-12-03" }))[0]);
  const [, list] = await call("a", "GET", "/api/expenses"); log("ali list length", list.length);
  log("register bob", (await call("b", "POST", "/api/register", { username: "bob", password: "secret2" }))[0]);
  log("bob list length", (await call("b", "GET", "/api/expenses"))[1].length);
  log("bob deletes ali's expense", (await call("b", "DELETE", "/api/expenses/" + list[0].id))[0]);
  log("ali still has it", (await call("a", "GET", "/api/expenses"))[1].length);
  log("logout ali", (await call("a", "POST", "/api/logout", {}))[0]);
  log("ali after logout", (await call("a", "GET", "/api/me"))[0]);
  log("login wrong pw", (await call("a", "POST", "/api/login", { username: "ali", password: "nope" }))[0]);
  log("login right pw", (await call("a", "POST", "/api/login", { username: "ali", password: "secret1" }))[0]);
  log("ali data back after login", (await call("a", "GET", "/api/expenses"))[1].length);
  log("ali deletes own", (await call("a", "DELETE", "/api/expenses/" + list[0].id))[0]);
  const Database = require("better-sqlite3");
  const row = new Database(dbFile).prepare("SELECT password_hash FROM users WHERE username='ali'").get();
  log("password stored hashed", row.password_hash.startsWith("$2"));
  srv.close(); require("fs").rmSync(dbFile, { force: true }); process.exit(0);
});
