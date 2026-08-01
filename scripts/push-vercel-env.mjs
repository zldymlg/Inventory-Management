import { readFileSync } from "fs";
import { execSync } from "child_process";
import path from "path";
import { fileURLToPath } from "url";
import readline from "readline";

const projectRoot = fileURLToPath(new URL("..", import.meta.url));
const envPath = path.join(projectRoot, ".env");

function loadEnvFile(filePath) {
  const contents = readFileSync(filePath, "utf8");
  const values = {};

  for (const line of contents.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const equalsIndex = trimmed.indexOf("=");
    if (equalsIndex === -1) continue;
    const key = trimmed.slice(0, equalsIndex).trim();
    const value = trimmed.slice(equalsIndex + 1).trim();
    values[key] = value;
  }

  return values;
}

function requireValue(values, key, fallback) {
  const value = (values[key] ?? process.env[key] ?? fallback ?? "").trim();
  if (!value) {
    return null;
  }
  return value;
}

function decodeJwtPayload(token) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3) {
    return null;
  }

  try {
    const payload = Buffer.from(parts[1].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
    return JSON.parse(payload);
  } catch {
    return null;
  }
}

function getSupabaseRefFromUrl(url) {
  try {
    return new URL(url).hostname.split(".")[0];
  } catch {
    return null;
  }
}

function assertMatchingSupabaseProject(url, token, label) {
  const urlRef = getSupabaseRefFromUrl(url);
  const payload = decodeJwtPayload(token);
  const tokenRef = payload?.ref;

  if (!urlRef || !tokenRef) {
    throw new Error(`Unable to verify ${label}. Check the Supabase URL and token.`);
  }

  if (urlRef !== tokenRef) {
    throw new Error(`Mismatched ${label}: Supabase URL ref ${urlRef} does not match token ref ${tokenRef}.`);
  }
}

function promptHidden(question) {
  const input = readline.createInterface({ input: process.stdin, output: process.stdout });
  const { stdout } = process;
  return new Promise((resolve) => {
    stdout.write(question);
    input.question("", (answer) => {
      input.close();
      stdout.write("\n");
      resolve(answer.trim());
    });
    input._writeToOutput = function _writeToOutput() {
      if (input.stdoutMuted) stdout.write("*");
    };
    input.stdoutMuted = true;
  });
}

function runVercelEnvAdd(name, environment, value, options = []) {
  const command = path.join(
    projectRoot,
    "node_modules",
    ".bin",
    process.platform === "win32" ? "vercel.cmd" : "vercel",
  );
  const quotedValue = JSON.stringify(value);
  const args = ["env", "add", name, environment, "--value", quotedValue, "--force", "--yes", ...options];
  execSync(`"${command}" ${args.join(" ")}`, { stdio: "inherit", cwd: projectRoot, shell: true });
}

const fileEnv = loadEnvFile(envPath);

async function main() {
  const supabaseUrl = requireValue(fileEnv, "VITE_SUPABASE_URL");
  const supabaseAnonKey = requireValue(fileEnv, "VITE_SUPABASE_ANON_KEY");
  const defaultAdminEmail = requireValue(fileEnv, "VITE_DEFAULT_ADMIN_EMAIL", "soccom@parish.org") || "soccom@parish.org";
  const publicSiteUrl = requireValue(fileEnv, "VITE_PUBLIC_SITE_URL", "https://www.hjmpinventory.me") || "https://www.hjmpinventory.me";
  const apiBaseUrl = (fileEnv.VITE_API_BASE_URL ?? process.env.VITE_API_BASE_URL ?? "").trim();
  const supabaseServiceRoleKey = requireValue(fileEnv, "SUPABASE_SERVICE_ROLE_KEY") || (await promptHidden("Enter SUPABASE_SERVICE_ROLE_KEY: "));

  if (!supabaseServiceRoleKey) {
    throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY.");
  }

  const supabaseDatabaseUrl = requireValue(fileEnv, "SUPABASE_URL", supabaseUrl) || supabaseUrl;
  assertMatchingSupabaseProject(supabaseUrl, supabaseAnonKey, "Supabase anon key");
  assertMatchingSupabaseProject(supabaseUrl, supabaseServiceRoleKey, "Supabase service role key");

  const browserTargets = "production,preview,development";
  const secretTargets = "production,preview";

  runVercelEnvAdd("VITE_SUPABASE_URL", browserTargets, supabaseUrl, ["--no-sensitive"]);
  runVercelEnvAdd("VITE_SUPABASE_ANON_KEY", browserTargets, supabaseAnonKey, ["--no-sensitive"]);
  runVercelEnvAdd("VITE_DEFAULT_ADMIN_EMAIL", browserTargets, defaultAdminEmail, ["--no-sensitive"]);
  runVercelEnvAdd("VITE_PUBLIC_SITE_URL", browserTargets, publicSiteUrl, ["--no-sensitive"]);

  if (apiBaseUrl) {
    runVercelEnvAdd("VITE_API_BASE_URL", "development", apiBaseUrl, ["--no-sensitive"]);
  }

  runVercelEnvAdd("SUPABASE_URL", browserTargets, supabaseDatabaseUrl, ["--no-sensitive"]);
  runVercelEnvAdd("SUPABASE_SERVICE_ROLE_KEY", secretTargets, supabaseServiceRoleKey);
  runVercelEnvAdd("PUBLIC_SITE_URL", browserTargets, publicSiteUrl, ["--no-sensitive"]);

  console.log("Vercel environment variables updated for production, preview, and development.");
}

main().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});