import { readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
// Deployed builds also run checks. Unit tests never inherit production credentials.
const env = {
  ...process.env,
  VERCEL: "0",
  WORKER_ENABLED: "false",
  ANALYSIS_ENABLED: "true",
  EXECUTION_MODE: "persistent",
};
for (const name of Object.keys(env))
  if (/TOKEN|SECRET|PASSWORD|API_KEY/.test(name) || name === "DATABASE_URL")
    delete env[name];
const files = readdirSync("tests")
  .filter((name) => name.endsWith(".test.ts"))
  .map((name) => `tests/${name}`);
const result = spawnSync(
  process.execPath,
  ["--import", "tsx", "--test", ...files],
  { env, stdio: "inherit" },
);
process.exit(result.status ?? 1);
