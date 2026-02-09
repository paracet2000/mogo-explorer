import fs from "fs";
import path from "path";
import { execSync } from "child_process";

const args = process.argv.slice(2);
const argMap = new Map();

for (let i = 0; i < args.length; i += 1) {
  const part = args[i];
  if (!part.startsWith("--")) continue;
  const [key, inlineValue] = part.split("=");
  if (inlineValue !== undefined) {
    argMap.set(key, inlineValue);
  } else {
    const next = args[i + 1];
    if (next && !next.startsWith("--")) {
      argMap.set(key, next);
      i += 1;
    } else {
      argMap.set(key, true);
    }
  }
}

const envTarget = String(argMap.get("--env") || "local").toLowerCase();
const message = argMap.get("--message") || argMap.get("-m");
const overrideBaseUrl = argMap.get("--base-url");

if (!message) {
  console.error("Missing commit message. Use --message \"your message\"");
  process.exit(1);
}

if (envTarget !== "local" && envTarget !== "prod" && envTarget !== "production") {
  console.error("Invalid --env. Use local or prod.");
  process.exit(1);
}

const configPath = path.join(process.cwd(), "pushgit.config.json");
let config = null;

if (fs.existsSync(configPath)) {
  try {
    config = JSON.parse(fs.readFileSync(configPath, "utf8"));
  } catch (err) {
    console.error("Failed to parse pushgit.config.json", err.message);
    process.exit(1);
  }
}

const isProd = envTarget === "prod" || envTarget === "production";
let baseUrl = overrideBaseUrl;

if (!baseUrl && config) {
  baseUrl = isProd ? config.prodBaseUrl : config.localBaseUrl;
}

if (!baseUrl) {
  if (isProd) {
    console.error("Missing BASE_URL for prod. Provide --base-url or pushgit.config.json");
    process.exit(1);
  }
  baseUrl = "http://localhost:3000";
}

const envPath = path.join(process.cwd(), ".env");

function setBaseUrl(nextUrl) {
  if (!fs.existsSync(envPath)) {
    console.warn(".env not found. Skipping BASE_URL update.");
    return;
  }

  const envRaw = fs.readFileSync(envPath, "utf8");
  const lines = envRaw.split(/\r?\n/);
  let replaced = false;

  const nextLines = lines.map((line) => {
    if (line.startsWith("BASE_URL=")) {
      replaced = true;
      return `BASE_URL=${nextUrl}`;
    }
    return line;
  });

  if (!replaced) {
    nextLines.push(`BASE_URL=${nextUrl}`);
  }

  fs.writeFileSync(envPath, nextLines.join("\n"));
  console.log(`BASE_URL set to ${nextUrl}`);
}

const localBaseUrl = (config && config.localBaseUrl) || "http://localhost:3000";
const prodBaseUrl = overrideBaseUrl || (config && config.prodBaseUrl);

if (isProd && !prodBaseUrl) {
  console.error("Missing BASE_URL for prod. Provide --base-url or pushgit.config.json");
  process.exit(1);
}

function run(cmd) {
  return execSync(cmd, { stdio: "pipe" }).toString().trim();
}

setBaseUrl(isProd ? prodBaseUrl : localBaseUrl);

try {
  const status = run("git status --porcelain");
  if (status) {
    run("git add .");
    try {
      run(`git commit -m "${String(message).replace(/\"/g, "\\\"")}"`);
    } catch (err) {
      const msg = err.stdout?.toString() || err.message;
      console.error("Commit failed", msg);
      process.exit(1);
    }
  } else {
    console.log("No changes to commit.");
  }

  let pushOutput = "";
  try {
    pushOutput = run("git push");
    console.log("Push success");
  } catch (err) {
    const msg = err.stdout?.toString() || err.message;
    console.error("Push failed", msg);
    process.exit(1);
  }

  if (pushOutput) {
    console.log(pushOutput);
  }
} finally {
  if (isProd) {
    setBaseUrl(localBaseUrl);
  }
}
