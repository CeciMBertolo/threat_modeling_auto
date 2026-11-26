import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
export function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}
export function passwordMatches(password: string, value: string) {
  const [salt, expected] = value.split(":");
  if (
    !salt ||
    salt.length > 128 ||
    !expected ||
    !/^[0-9a-f]{128}$/.test(expected)
  )
    return false;
  return timingSafeEqual(
    scryptSync(password, salt, 64),
    Buffer.from(expected, "hex"),
  );
}
