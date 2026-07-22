/**
 * Fail if tracked files look like they contain real secrets.
 * Run: node scripts/check-no-secrets.mjs
 */
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

const patterns = [
  /pxio_live_[A-Za-z0-9]{16,}/g,
  /sk-[A-Za-z0-9]{20,}/g,
  /sk-proj-[A-Za-z0-9_-]{20,}/g,
  /ghp_[A-Za-z0-9]{20,}/g,
  /xai-[A-Za-z0-9]{20,}/g,
  /AKIA[0-9A-Z]{16}/g,
  /-----BEGIN (RSA |OPENSSH |EC )?PRIVATE KEY-----/g,
];

const files = execSync("git ls-files", { encoding: "utf8" })
  .split("\n")
  .map((s) => s.trim())
  .filter(Boolean)
  .filter((f) => !f.startsWith("node_modules/"));

let bad = 0;
for (const file of files) {
  let text = "";
  try {
    text = readFileSync(file, "utf8");
  } catch {
    continue;
  }
  for (const re of patterns) {
    re.lastIndex = 0;
    if (re.test(text)) {
      console.error(`SECRET PATTERN in tracked file: ${file} (${re})`);
      bad++;
    }
  }
}

if (bad) {
  console.error(`\nFailed: ${bad} secret-looking match(es). Remove keys from git.`);
  process.exit(1);
}
console.log("OK — no secret-looking patterns in tracked files.");
