import {
  createHash,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { cookies } from "next/headers";
import { db } from "../repositories/sqlite";
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const key = "tm_session";
export function passwordMatches(password: string) {
  const value = process.env.ADMIN_PASSWORD_HASH;
  if (!value)
    throw new Error("Set ADMIN_PASSWORD_HASH before starting the app.");
  const [salt, expected] = value.split(":");
  if (!salt || !expected || !/^[0-9a-f]{128}$/.test(expected))
    throw new Error("Invalid password hash configuration.");
  const actual = scryptSync(password, salt, 64);
  return timingSafeEqual(actual, Buffer.from(expected, "hex"));
}
export async function authorized() {
  const token = (await cookies()).get(key)?.value;
  if (!token) return false;
  const c = await db();
  return !!(
    await c.execute({
      sql: "SELECT token_hash FROM sessions WHERE token_hash=? AND expires_at>?",
      args: [digest(token), Date.now()],
    })
  ).rows[0];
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
export async function login(email: string, password: string) {
  const c = await db();
  const now = Date.now();
  // Single-operator demo: a global limit cannot be bypassed with spoofed forwarded IPs.
  const limit = await c.execute({
    sql: `INSERT INTO login_limits VALUES ('operator',1,?)
      ON CONFLICT(key) DO UPDATE SET
      attempts=CASE WHEN reset_at<? THEN 1 ELSE attempts+1 END,
      reset_at=CASE WHEN reset_at<? THEN excluded.reset_at ELSE reset_at END
      RETURNING attempts`,
    args: [now + 900_000, now, now],
  });
  if (Number(limit.rows[0]?.attempts) > 12)
    throw new HttpError(429, "Demasiados intentos. Esperá 15 minutos.");
  const validPassword = passwordMatches(password);
  if (
    !validPassword ||
    email !== (process.env.ADMIN_EMAIL || "admin@admin.com")
  )
    throw new HttpError(401, "Credenciales incorrectas.");
  const token = randomBytes(32).toString("hex");
  await c.execute({
    sql: "DELETE FROM sessions WHERE expires_at<?",
    args: [now],
  });
  await c.execute({
    sql: "INSERT INTO sessions VALUES (?,?)",
    args: [digest(token), now + 8 * 3600_000],
  });
  (await cookies()).set(key, token, {
    httpOnly: true,
    secure: (process.env.APP_ORIGIN || "").startsWith("https:"),
    sameSite: "strict",
    path: "/",
    maxAge: 8 * 3600,
  });
}
export async function logout() {
  const jar = await cookies();
  const token = jar.get(key)?.value;
  if (token)
    await (
      await db()
    ).execute({
      sql: "DELETE FROM sessions WHERE token_hash=?",
      args: [digest(token)],
    });
  jar.delete(key);
}
