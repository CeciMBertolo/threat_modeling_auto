import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { db } from "../repositories/sqlite";
import { passwordMatches as matches } from "./password";
export { hashPassword } from "./password";
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const key = "tm_session";
export { passwordMatches } from "./password";
export async function userForSession(token?: string) {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const c = await db();
  const row = (
    await c.execute({
      sql: "SELECT u.id,u.username FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>? AND u.active=1",
      args: [digest(token), Date.now()],
    })
  ).rows[0];
  return row ? { id: String(row.id), username: String(row.username) } : null;
}
export async function currentUser() {
  return userForSession((await cookies()).get(key)?.value);
}
export async function authorized() {
  return Boolean(await currentUser());
}
export async function requireAuth() {
  if (!(await authorized()))
    throw new HttpError(401, "Iniciá sesión para continuar.");
}
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function sameOrigin(request: Request) {
  const expected = process.env.APP_ORIGIN || new URL(request.url).origin;
  if (request.headers.get("origin") !== expected)
    throw new HttpError(403, "Origen no permitido.");
}
export async function verifyCredentials(username: string, password: string) {
  const normalized = username.trim().toLowerCase();
  const c = await db(),
    now = Date.now();
  const limits = await c.batch(
    ["global", `account:${digest(normalized)}`].map((key) => ({
      sql: `INSERT INTO login_limits VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN reset_at<? THEN 1 ELSE attempts+1 END, reset_at=CASE WHEN reset_at<? THEN excluded.reset_at ELSE reset_at END RETURNING attempts`,
      args: [key, now + 900000, now, now],
    })),
    "write",
  );
  if (
    Number(limits[0].rows[0]?.attempts) > 30 ||
    Number(limits[1].rows[0]?.attempts) > 8
  )
    throw new HttpError(429, "Demasiados intentos. Esperá 15 minutos.");
  const row = (
    await c.execute({
      sql: "SELECT id,username,password_hash,active FROM users WHERE username=? COLLATE NOCASE",
      args: [normalized],
    })
  ).rows[0];
  const valid = matches(
    password,
    row ? String(row.password_hash) : `unknown-user-timing:${"0".repeat(128)}`,
  );
  if (!row || !valid || row.active !== 1)
    throw new HttpError(401, "Credenciales incorrectas.");
  await c.execute({
    sql: "DELETE FROM login_limits WHERE key=?",
    args: [`account:${digest(normalized)}`],
  });
  return { id: String(row.id), username: String(row.username) };
}
export async function startSession(username: string, password: string) {
  const user = await verifyCredentials(username, password);
  const c = await db(),
    now = Date.now(),
    token = randomBytes(32).toString("hex");
  await c.batch(
    [
      { sql: "DELETE FROM sessions WHERE expires_at<?", args: [now] },
      {
        sql: "INSERT INTO sessions(token_hash,expires_at,user_id) VALUES (?,?,?)",
        args: [digest(token), now + 8 * 3600000, user.id],
      },
    ],
    "write",
  );
  return { token, user };
}
export async function login(username: string, password: string) {
  const { token } = await startSession(username, password);
  (await cookies()).set(key, token, {
    httpOnly: true,
    secure:
      process.env.NODE_ENV === "production" ||
      (process.env.APP_ORIGIN || "").startsWith("https:"),
    sameSite: "strict",
    path: "/",
    maxAge: 8 * 3600,
  });
}
export async function revokeSession(token?: string) {
  if (token)
    await (
      await db()
    ).execute({
      sql: "DELETE FROM sessions WHERE token_hash=?",
      args: [digest(token)],
    });
}
export async function logout() {
  const jar = await cookies();
  await revokeSession(jar.get(key)?.value);
  jar.delete(key);
}
