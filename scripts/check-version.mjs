import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const versionPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

function parseVersion(version, source) {
  const match = typeof version === "string" && version.match(versionPattern);
  if (!match || match[0] !== version) throw new Error(`${source} must use a stable MAJOR.MINOR.PATCH version.`);
  return match.slice(1).map(BigInt);
}

function readJson(fileName) {
  return JSON.parse(readFileSync(new URL(`../${fileName}`, import.meta.url), "utf8"));
}

try {
  const current = readJson("package.json").version;
  const lockfile = readJson("package-lock.json");
  parseVersion(current, "package.json");
  if (lockfile.version !== current || lockfile.packages?.[""]?.version !== current) {
    throw new Error("The package and lockfile versions must match. Use npm version to update both.");
  }

  const [baseRef] = process.argv.slice(2);
  if (baseRef !== undefined) {
    if (!baseRef.trim()) throw new Error("A base Git ref is required for the version comparison.");
    const basePackage = execFileSync("git", ["show", "--end-of-options", `${baseRef}:package.json`], { encoding: "utf8" });
    const previous = JSON.parse(basePackage).version;
    const [major, minor, patch] = parseVersion(previous, "Base package.json");
    const allowed = [`${major}.${minor}.${patch + 1n}`, `${major}.${minor + 1n}.0`, `${major + 1n}.0.0`];
    if (!allowed.includes(current)) {
      throw new Error(`Version ${current} must be the next patch, minor, or major version after ${previous}. Choose ${allowed.join(", ")}.`);
    }
    console.log(`Version bump verified (${previous} → ${current}).`);
  } else {
    console.log(`Package and lockfile versions match (${current}).`);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
