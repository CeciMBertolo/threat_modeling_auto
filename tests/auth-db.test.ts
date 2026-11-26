import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createClient } from "@libsql/client";
import { hashPassword, passwordMatches } from "../src/server/security/password";
import { db } from "../src/server/repositories/sqlite";
import {
  startSession,
  userForSession,
  revokeSession,
  verifyCredentials,
} from "../src/server/security/auth";
const dir = await mkdtemp(path.join(tmpdir(), "tm-users-"));
process.env.DATABASE_URL = `file:${dir}/auth.sqlite`;
const old = createClient({ url: process.env.DATABASE_URL });
await old.execute(
  "CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,expires_at INTEGER NOT NULL)",
);
old.close();
const c = await db();
const password = "fixture-password";
for (const name of ["operator_one", "operator_two"])
  await c.execute({
    sql: "INSERT INTO users VALUES (?,?,?,1)",
    args: [crypto.randomUUID(), name, hashPassword(password)],
  });
await test("users have independently salted hashes and legacy sessions gain an owner column", async () => {
  const rows = (await c.execute("SELECT password_hash FROM users")).rows;
  assert.notEqual(rows[0].password_hash, rows[1].password_hash);
  for (const row of rows) {
    assert.ok(passwordMatches(password, String(row.password_hash)));
    assert.ok(!String(row.password_hash).includes(password));
  }
  assert.ok(
    (await c.execute("PRAGMA table_info(sessions)")).rows.some(
      (r) => r.name === "user_id",
    ),
  );
});
await test("two database users sign in independently and only hashed session tokens are stored", async () => {
  const a = await startSession("operator_one", password),
    b = await startSession("OPERATOR_TWO", password);
  assert.equal((await userForSession(a.token))?.username, "operator_one");
  assert.equal((await userForSession(b.token))?.username, "operator_two");
  assert.notEqual(a.token, b.token);
  const stored = (await c.execute("SELECT token_hash FROM sessions")).rows.map(
    (r) => r.token_hash,
  );
  assert.ok(!stored.includes(a.token));
  assert.ok(!stored.includes(b.token));
  await revokeSession(a.token);
  assert.equal(await userForSession(a.token), null);
  assert.equal((await userForSession(b.token))?.username, "operator_two");
});
await test("disabled users, expired sessions and obsolete demo credentials cannot authorize", async () => {
  const s = await startSession("operator_one", password);
  await c.execute({
    sql: "UPDATE users SET active=0 WHERE id=?",
    args: [s.user.id],
  });
  assert.equal(await userForSession(s.token), null);
  await assert.rejects(
    verifyCredentials("operator_one", password),
    /Credenciales incorrectas/,
  );
  const b = await startSession("operator_two", password);
  await c.execute("UPDATE sessions SET expires_at=0");
  assert.equal(await userForSession(b.token), null);
  await assert.rejects(
    verifyCredentials("admin@admin.com", "admin"),
    /Credenciales incorrectas/,
  );
});
await test("incorrect credentials are rate limited by account without blocking the other account", async () => {
  for (let i = 0; i < 9; i++)
    await assert.rejects(verifyCredentials("unknown_operator", "incorrect"));
  await assert.rejects(
    verifyCredentials("unknown_operator", "incorrect"),
    /Demasiados intentos/,
  );
  assert.equal(
    (await verifyCredentials("operator_two", password)).username,
    "operator_two",
  );
});
await test("successful authentication clears the account failure counter", async () => {
  for (let i = 0; i < 9; i++)
    assert.equal(
      (await verifyCredentials("operator_two", password)).username,
      "operator_two",
    );
});
c.close();
