import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";

const versionPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const repoRoot = new URL("../", import.meta.url);
const defaultBaseRef = "origin/main";

function parseVersion(version, source) {
  const match = typeof version === "string" && version.match(versionPattern);
  if (!match || match[0] !== version) throw new Error(`${source} must use a stable MAJOR.MINOR.PATCH version.`);
  return match.slice(1).map(BigInt);
}

function readJson(fileName) {
  return JSON.parse(readFileSync(new URL(fileName, repoRoot), "utf8"));
}

function readCurrentVersion() {
  const current = readJson("package.json").version;
  const lockfile = readJson("package-lock.json");
  parseVersion(current, "package.json");
  if (lockfile.version !== current || lockfile.packages?.[""]?.version !== current) {
    throw new Error("The package and lockfile versions must match. Reconcile both files before continuing.");
  }
  return current;
}

function readVersionPlan(baseRef) {
  if (!baseRef.trim()) throw new Error("A base Git ref is required for the version comparison.");
  const basePackage = execFileSync("git", ["show", "--end-of-options", `${baseRef}:package.json`], {
    cwd: repoRoot,
    encoding: "utf8",
  });
  const previous = JSON.parse(basePackage).version;
  const [major, minor, patch] = parseVersion(previous, "Base package.json");
  return {
    previous,
    increments: new Map([
      ["patch", `${major}.${minor}.${patch + 1n}`],
      ["minor", `${major}.${minor + 1n}.0`],
      ["major", `${major + 1n}.0.0`],
    ]),
  };
}

function checkVersion(baseRef) {
  const current = readCurrentVersion();
  if (baseRef === undefined) {
    console.log(`Package and lockfile versions match (${current}).`);
    return;
  }

  const { previous, increments } = readVersionPlan(baseRef);
  const allowed = [...increments.values()];
  if (!allowed.includes(current)) {
    throw new Error(`Version ${current} must be the next patch, minor, or major version after ${previous}. Choose ${allowed.join(", ")}.`);
  }
  console.log(`Version bump verified (${previous} → ${current}).`);
}

function readBumpPlan(baseRef) {
  const current = readCurrentVersion();
  const { previous, increments } = readVersionPlan(baseRef);
  if (current !== previous && ![...increments.values()].includes(current)) {
    throw new Error(`Version ${current} is out of sync with ${baseRef} (${previous}). Check the base ref and update your branch before bumping.`);
  }
  return { current, previous, increments };
}

function bumpVersion(increment, baseRef = defaultBaseRef, preview) {
  const { current, previous, increments } = readBumpPlan(baseRef);
  if (preview && (preview.current !== current || preview.previous !== previous)) {
    throw new Error("The working version or release base changed while the picker was open. Run it again to review the new options.");
  }
  const next = increments.get(increment);
  if (!next) throw new Error("Usage: npm run version:bump -- <patch|minor|major> [base-ref]");

  if (current === next) {
    console.log(`Version ${current} is already the next ${increment} after ${baseRef} (${previous}).`);
    return;
  }
  const npmCli = process.env.npm_execpath;
  if (!npmCli) throw new Error("Run this command through npm run version:bump or npm run version:pick.");
  execFileSync(process.execPath, [npmCli, "version", next, "--no-git-tag-version", "--ignore-scripts"], {
    cwd: repoRoot,
    stdio: "inherit",
  });
  if (readCurrentVersion() !== next) throw new Error(`Expected the package and lockfile to be updated to ${next}.`);
  console.log(`Updated ${current} → ${next} (${increment} from ${baseRef} at ${previous}).`);
}

async function pickVersion(baseRef = defaultBaseRef) {
  const plan = readBumpPlan(baseRef);
  const options = [...plan.increments.keys()];
  console.log(`Working version ${plan.current} · Release base ${baseRef} (${plan.previous})`);
  for (const [index, increment] of options.entries()) {
    const next = plan.increments.get(increment);
    const annotation = next === plan.current ? " (already selected)" : "";
    console.log(`  ${index + 1}) ${increment} → ${next}${annotation}`);
  }

  const input = createInterface({ input: process.stdin, output: process.stdout });
  input.setPrompt("Choose a bump to apply [1/2/3, patch/minor/major, or Enter to cancel]: ");
  try {
    input.prompt();
    for await (const line of input) {
      const choice = line.trim().toLowerCase();
      if (choice === "" || choice === "q") break;
      const increment = options.find((option, index) => choice === option || choice === String(index + 1));
      if (increment) {
        bumpVersion(increment, baseRef, plan);
        return;
      }
      console.log("Choose 1, 2, or 3, or enter patch, minor, or major.");
      input.prompt();
    }
    console.log("Version selection cancelled.");
  } finally {
    input.close();
  }
}

try {
  const [command, ...args] = process.argv.slice(2);
  if (command === "check" && args.length <= 1) {
    checkVersion(...args);
  } else if (command === "bump" && args.length >= 1 && args.length <= 2) {
    bumpVersion(...args);
  } else if (command === "pick" && args.length <= 1) {
    await pickVersion(...args);
  } else {
    throw new Error("Commands: npm run version:check -- [base-ref], npm run version:bump -- <patch|minor|major> [base-ref], or npm run version:pick -- [base-ref]");
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
