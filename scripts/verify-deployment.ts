import assert from "node:assert/strict";
import { z } from "zod";
import { db } from "../src/server/repositories/sqlite";
import { passwordMatches } from "../src/server/security/password";
import { validateArchitecture } from "../src/server/domain/rules";
import type { Analysis } from "../src/shared/schemas";

const origin = new URL(process.argv[2]).origin;
let input = "";
for await (const chunk of process.stdin) {
  input += chunk;
  if (input.length > 4000) throw Error("Credential input too large");
}
const users = z
  .array(z.object({ username: z.string(), password: z.string() }))
  .length(2)
  .parse(JSON.parse(input));
const c = await db();
const cookies = new Set<string>();
async function call(path: string, cookie?: string, options: RequestInit = {}) {
  return fetch(origin + path, {
    ...options,
    redirect: "manual",
    signal: AbortSignal.timeout(20000),
    headers: { ...(cookie ? { Cookie: cookie } : {}), ...options.headers },
  });
}
const post = (value: unknown, requestOrigin = origin): RequestInit => ({
  method: "POST",
  headers: { Origin: requestOrigin, "Content-Type": "application/json" },
  body: JSON.stringify(value),
});
try {
  const tables = (
    await c.execute("SELECT name FROM sqlite_master WHERE type='table'")
  ).rows.map((r) => String(r.name));
  for (const table of [
    "users",
    "sessions",
    "login_limits",
    "analyses",
    "steps",
    "reviews",
    "knowledge",
    "knowledge_fts",
    "worker_state",
  ])
    assert.ok(tables.includes(table), `Missing table: ${table}`);
  assert.equal(
    (await c.execute("PRAGMA foreign_key_check")).rows.length,
    0,
    "Foreign key violations",
  );
  assert.ok(
    (
      await c.execute(
        "SELECT id FROM knowledge_fts WHERE knowledge_fts MATCH 'authentication' LIMIT 1",
      )
    ).rows.length > 0,
    "FTS5 unavailable",
  );
  const hashes: string[] = [];
  for (const user of users) {
    const row = (
      await c.execute({
        sql: "SELECT password_hash,active FROM users WHERE username=?",
        args: [user.username],
      })
    ).rows[0];
    assert.ok(row && row.active === 1, "Requested user not active");
    assert.ok(
      passwordMatches(user.password, String(row.password_hash)),
      "Stored hash does not match requested credentials",
    );
    hashes.push(String(row.password_hash));
  }
  assert.ok(hashes[0] !== hashes[1], "Users must have distinct salted hashes");
  const before = (
    await c.execute("SELECT id,status,payload FROM analyses ORDER BY id")
  ).rows;
  const demos = before
    .map((r) => JSON.parse(String(r.payload)) as Analysis)
    .filter((a) => a.demo);
  for (const a of demos) {
    assert.ok(a.architecture);
    validateArchitecture(a.architecture, a.chunks);
  }
  assert.equal((await call("/api/auth/session")).status, 401);
  assert.equal((await call("/api/analyses")).status, 401);
  assert.equal(
    (
      await call(
        "/api/auth/login",
        undefined,
        post(users[0], "https://untrusted.invalid"),
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await call(
        "/api/auth/login",
        undefined,
        post({
          username: users[0].username,
          password: "incorrect-fixture-password",
        }),
      )
    ).status,
    401,
  );
  const active: string[] = [];
  for (const user of users) {
    const login = await call("/api/auth/login", undefined, post(user));
    assert.equal(login.status, 200, "Login failed");
    const set = login.headers.get("set-cookie") || "";
    assert.ok(
      /HttpOnly/i.test(set) && /SameSite=strict/i.test(set),
      "Missing cookie protections",
    );
    if (origin.startsWith("https:"))
      assert.ok(/; Secure/i.test(set), "Missing Secure cookie");
    const cookie = set.split(";")[0];
    assert.ok(cookie.startsWith("tm_session="), "Missing session cookie");
    cookies.add(cookie);
    active.push(cookie);
    for (let i = 0; i < 2; i++) {
      const session = await call("/api/auth/session", cookie);
      assert.equal(session.status, 200, "Session did not persist");
      const data = await session.json();
      assert.ok(
        data.authenticated && data.user.username === user.username,
        "Wrong session identity",
      );
      assert.ok(
        !JSON.stringify(data).includes("password_hash"),
        "Hash leaked in session response",
      );
    }
    assert.equal((await call("/api/analyses", cookie)).status, 200);
    assert.equal((await call("/api/experiments", cookie)).status, 200);
    assert.equal((await call("/api/metrics", cookie)).status, 200);
    const state = await (await call("/api/status", cookie)).json();
    assert.equal(typeof state.analysisEnabled, "boolean");
    if (!state.analysisEnabled) {
      assert.equal(state.available, false, "Unexpected model executor");
      assert.equal(
        (
          await call(
            "/api/analyses",
            cookie,
            post({ title: "Must not enqueue", content: "fixture" }),
          )
        ).status,
        503,
      );
      if (demos[0])
        assert.equal(
          (
            await call(
              `/api/analyses/${demos[0].id}/confirm`,
              cookie,
              post({ architecture: demos[0].architecture }),
            )
          ).status,
          503,
        );
    }
  }
  assert.ok(active[0] !== active[1], "Accounts must have independent sessions");
  const loggedOut = await call("/api/auth/logout", active[0], post({}));
  assert.equal(loggedOut.status, 200);
  assert.equal((await loggedOut.json()).ok, true);
  assert.equal(
    (await call("/api/auth/session", active[0])).status,
    401,
    "Revoked token still accepted",
  );
  assert.equal(
    (await call("/api/analyses", active[0])).status,
    401,
    "Protected route accepted revoked token",
  );
  const root = await call("/", active[0]);
  assert.ok(
    [303, 307].includes(root.status) &&
      root.headers.get("location")?.endsWith("/login"),
    "Protected page did not redirect",
  );
  assert.equal(
    (await call("/api/auth/session", active[1])).status,
    200,
    "Logout invalidated other account",
  );
  const after = (await c.execute("SELECT id,status FROM analyses ORDER BY id"))
    .rows;
  assert.deepEqual(
    after.map((r) => [r.id, r.status]),
    before.map((r) => [r.id, r.status]),
    "Verification changed the analysis state",
  );
  console.log(
    JSON.stringify({
      origin,
      verified: users.map((u) => u.username),
      session: "login/persistence/revocation/independent accounts",
      cookies: "HttpOnly/SameSite Strict; Secure on HTTPS",
      csrf: "rejected",
      schema: "tables + foreign keys + FTS5 + demo evidence valid",
      analyses: before.length,
      syntheticRfcs: demos.length,
      execution: "read-only verification; no inference invoked",
    }),
  );
} finally {
  for (const cookie of cookies)
    await call("/api/auth/logout", cookie, post({})).catch(() => {});
  c.close();
}
