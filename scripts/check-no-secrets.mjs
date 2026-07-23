/**
 * Fail if source files look like they contain real secrets.
 * Works with or without git (Vercel build has no .git).
 * Run: node scripts/check-no-secrets.mjs
 */
import { execSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const patterns = [
  /pxio_live_[A-Za-z0-9]{16,}/g,
  /sk-[A-Za-z0-9]{20,}/g,
  /sk-proj-[A-Za-z0-9_-]{20,}/g,
  /ghp_[A-Za-z0-9]{20,}/g,
  /xai-[A-Za-z0-9]{20,}/g,
  /AKIA[0-9A-Z]{16}/g,
  /-----BEGIN (RSA |OPENSSH |EC )?PRIVATE KEY-----/g,
];

const SKIP_DIRS = new Set([
  "node_modules",
  ".next",
  ".git",
  ".vercel",
  "out",
  "dist",
  "coverage",
]);

function walk(dir, out = []) {
  let entries = [];
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    if (e.name.startsWith(".") && e.name !== ".env.example" && e.name !== ".env.local.example") {
      if (SKIP_DIRS.has(e.name) || e.name === ".env" || e.name === ".env.local") continue;
    }
    if (SKIP_DIRS.has(e.name)) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.isFile()) out.push(p);
  }
  return out;
}

function listFiles() {
  try {
    const listed = execSync("git ls-files", {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    })
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    if (listed.length) return listed;
  } catch {
    /* no git on Vercel / Docker */
  }
  return walk(process.cwd()).map((p) =>
    p.startsWith(process.cwd())
      ? p.slice(process.cwd().length + 1).replace(/\\/g, "/")
      : p.replace(/\\/g, "/"),
  );
}

const files = listFiles().filter(
  (f) =>
    !f.startsWith("node_modules/") &&
    !f.includes("package-lock.json") &&
    !f.endsWith(".map"),
);

let bad = 0;
for (const file of files) {
  let text = "";
  try {
    text = readFileSync(file, "utf8");
  } catch {
    continue;
  }
  // Skip binary-ish
  if (text.includes("\u0000")) continue;
  for (const re of patterns) {
    re.lastIndex = 0;
    if (re.test(text)) {
      console.error(`SECRET PATTERN in file: ${file}`);
      bad++;
    }
  }
}

if (bad) {
  console.error(`\nFailed: ${bad} secret-looking match(es). Remove keys before ship.`);
  process.exit(1);
}
console.log("OK — no secret-looking patterns in source files.");
