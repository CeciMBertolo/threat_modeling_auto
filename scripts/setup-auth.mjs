import { randomBytes, scryptSync } from "node:crypto";
// Read the password from stdin. Redirect stdout directly to a private env file.
let password = "";
for await (const chunk of process.stdin) password += chunk;
password = password.trim();
if (!password) throw new Error("Provide password through stdin.");
const salt = randomBytes(24).toString("hex");
process.stdout.write(
  `ADMIN_PASSWORD_HASH=${salt}:${scryptSync(password, salt, 64).toString("hex")}\n`,
);
