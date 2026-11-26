import { createInterface } from "node:readline";
import { z } from "zod";
import { db } from "../src/server/repositories/sqlite";
import { hashPassword } from "../src/server/security/password";
const input = createInterface({ input: process.stdin, terminal: false });
const line = await new Promise<string>((resolve) =>
  input.once("line", resolve),
);
input.close();
const users = z
  .array(
    z.object({
      username: z.string().regex(/^[a-z0-9_.-]{3,64}$/),
      password: z.string().min(8).max(200),
    }),
  )
  .min(1)
  .max(20)
  .parse(JSON.parse(line));
const c = await db();
for (const user of users)
  await c.batch(
    [
      {
        sql: "INSERT INTO users(id,username,password_hash,active) VALUES (?,?,?,1) ON CONFLICT(username) DO UPDATE SET password_hash=excluded.password_hash,active=1",
        args: [crypto.randomUUID(), user.username, hashPassword(user.password)],
      },
      {
        sql: "DELETE FROM sessions WHERE user_id=(SELECT id FROM users WHERE username=?)",
        args: [user.username],
      },
    ],
    "write",
  );
console.log(
  JSON.stringify({
    provisioned: users.map((u) => u.username),
    passwordStorage: "scrypt; unique salt per user",
  }),
);
c.close();
