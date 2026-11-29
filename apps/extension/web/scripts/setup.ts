import { execSync, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { cancel, intro, outro, spinner, text } from "@clack/prompts";
import toml from "@iarna/toml";

type CommandResult = string | { error: true; message: string };

interface DatabaseConfig {
  name: string;
  id: string;
}

interface SetupConfig {
  prodWorkerName: string;
  devWorkerName: string;
  prodDatabase: DatabaseConfig;
  devDatabase: DatabaseConfig;
}

function executeCommand(command: string): CommandResult {
  try {
    return execSync(command, { encoding: "utf-8", stdio: "pipe" });
  } catch (error: any) {
    return {
      error: true,
      message: String(error.stdout || error.stderr || error.message || error)
    };
  }
}

function fail(message: string, details?: string): never {
  console.error(`\x1b[31m${message}\x1b[0m`);
  if (details) {
    console.error(details);
  }
  cancel("Operation cancelled.");
  process.exit(1);
}

function expectCommandOutput(
  result: CommandResult,
  errorMessage: string
): string {
  if (typeof result !== "string") {
    fail(errorMessage, result.message);
  }

  return result;
}

async function prompt(message: string, defaultValue: string): Promise<string> {
  const value = await text({
    message: `${message} (${defaultValue}):`,
    placeholder: defaultValue,
    defaultValue
  });

  if (typeof value !== "string") {
    fail("Prompt cancelled.");
  }

  const trimmedValue = value.trim();
  return trimmedValue || defaultValue;
}

function readWranglerToml() {
  const wranglerTomlPath = path.join(__dirname, "..", "wrangler.toml");
  const wranglerTomlContent = fs.readFileSync(wranglerTomlPath, "utf-8");
  const wranglerToml = toml.parse(wranglerTomlContent);

  return { wranglerTomlPath, wranglerToml };
}

function getEnvVar(content: string, key: string) {
  const match = content.match(new RegExp(`^${key}=(.*)$`, "m"));
  return match?.[1] ?? "";
}

function upsertEnvVar(content: string, key: string, value: string) {
  const normalizedContent = content.trimEnd();
  const nextLine = `${key}=${value}`;
  const pattern = new RegExp(`^${key}=.*$`, "m");

  if (pattern.test(normalizedContent)) {
    return normalizedContent.replace(pattern, nextLine);
  }

  return normalizedContent ? `${normalizedContent}\n${nextLine}` : nextLine;
}

function generateSecureRandomString(length: number) {
  return crypto
    .randomBytes(Math.ceil(length / 2))
    .toString("hex")
    .slice(0, length);
}

function extractDatabaseId(output: string) {
  const quotedMatch = output.match(/database_id = "([0-9a-f-]+)"/i);
  if (quotedMatch?.[1]) {
    return quotedMatch[1];
  }

  const uuidMatch = output.match(
    /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i
  );
  return uuidMatch?.[0] ?? "";
}

function getOrCreateDatabaseId(databaseName: string) {
  const createResult = executeCommand(
    `pnpm exec wrangler d1 create ${databaseName}`
  );
  if (typeof createResult === "string") {
    const createdDatabaseId = extractDatabaseId(createResult);
    if (createdDatabaseId) {
      return createdDatabaseId;
    }
  }

  const infoResult = expectCommandOutput(
    executeCommand(`pnpm exec wrangler d1 info ${databaseName}`),
    `Failed to create or read D1 database "${databaseName}".`
  );
  const databaseId = extractDatabaseId(infoResult);

  if (!databaseId) {
    fail(`Failed to determine database ID for "${databaseName}".`, infoResult);
  }

  return databaseId;
}

function updateWranglerToml(config: SetupConfig) {
  const { wranglerTomlPath, wranglerToml } = readWranglerToml();
  const envConfig = (wranglerToml.env as toml.JsonMap | undefined) ?? {};
  const devConfig = (envConfig.dev as toml.JsonMap | undefined) ?? {};

  wranglerToml.name = config.prodWorkerName;
  delete wranglerToml.services;
  wranglerToml.d1_databases = [
    {
      binding: "DATABASE",
      database_name: config.prodDatabase.name,
      database_id: config.prodDatabase.id,
      migrations_dir: "./drizzle"
    }
  ];

  envConfig.dev = {
    ...devConfig,
    name: config.devWorkerName,
    d1_databases: [
      {
        binding: "DATABASE",
        database_name: config.devDatabase.name,
        database_id: config.devDatabase.id,
        migrations_dir: "./drizzle"
      }
    ]
  };

  wranglerToml.env = envConfig;
  fs.writeFileSync(wranglerTomlPath, toml.stringify(wranglerToml));
}

async function configureWorkersAndDatabases() {
  const { wranglerToml } = readWranglerToml();
  const defaultProdWorkerName = String(wranglerToml.name ?? "onpiste");
  const envConfig = (wranglerToml.env as toml.JsonMap | undefined) ?? {};
  const devConfig = (envConfig.dev as toml.JsonMap | undefined) ?? {};
  const prodDatabases =
    (wranglerToml.d1_databases as toml.JsonMap[] | undefined) ?? [];
  const devDatabases =
    (devConfig.d1_databases as toml.JsonMap[] | undefined) ?? [];

  intro("Configure Cloudflare Workers + D1");

  const prodWorkerName = await prompt(
    "Enter the production Worker name",
    defaultProdWorkerName
  );
  const devWorkerName = await prompt(
    "Enter the dev Worker name",
    String(devConfig.name ?? `${prodWorkerName}-dev`)
  );
  const prodDatabaseName = await prompt(
    "Enter the production D1 database name",
    String(prodDatabases[0]?.database_name ?? `${prodWorkerName}-db`)
  );
  const devDatabaseName = await prompt(
    "Enter the dev D1 database name",
    String(devDatabases[0]?.database_name ?? `${prodWorkerName}-dev-db`)
  );

  const prodDbSpinner = spinner();
  prodDbSpinner.start(
    `Ensuring production D1 database "${prodDatabaseName}" exists...`
  );
  const prodDatabaseId = getOrCreateDatabaseId(prodDatabaseName);
  prodDbSpinner.stop(`Production D1 database ready: ${prodDatabaseName}`);

  const devDbSpinner = spinner();
  devDbSpinner.start(`Ensuring dev D1 database "${devDatabaseName}" exists...`);
  const devDatabaseId = getOrCreateDatabaseId(devDatabaseName);
  devDbSpinner.stop(`Dev D1 database ready: ${devDatabaseName}`);

  updateWranglerToml({
    prodWorkerName,
    devWorkerName,
    prodDatabase: { name: prodDatabaseName, id: prodDatabaseId },
    devDatabase: { name: devDatabaseName, id: devDatabaseId }
  });

  outro("wrangler.toml updated for Workers/OpenNext.");
}

async function updateDevVars() {
  intro("Configure local Cloudflare runtime variables");

  const devVarsPath = path.join(__dirname, "..", ".dev.vars");
  const existingContent = fs.existsSync(devVarsPath)
    ? fs.readFileSync(devVarsPath, "utf-8")
    : "";

  const googleClientId = await prompt(
    "Enter your Google Client ID (enter to skip)",
    getEnvVar(existingContent, "AUTH_GOOGLE_ID")
  );
  const googleClientSecret = await prompt(
    "Enter your Google Client Secret (enter to skip)",
    getEnvVar(existingContent, "AUTH_GOOGLE_SECRET")
  );

  let nextContent = existingContent;
  nextContent = upsertEnvVar(nextContent, "AUTH_GOOGLE_ID", googleClientId);
  nextContent = upsertEnvVar(
    nextContent,
    "AUTH_GOOGLE_SECRET",
    googleClientSecret
  );
  nextContent = upsertEnvVar(
    nextContent,
    "AUTH_SECRET",
    getEnvVar(existingContent, "AUTH_SECRET") || generateSecureRandomString(32)
  );
  nextContent = upsertEnvVar(nextContent, "NEXTJS_ENV", "development");

  fs.writeFileSync(devVarsPath, `${nextContent}\n`);
  outro(".dev.vars updated.");
}

function runMigration(command: string, label: string) {
  const migrationSpinner = spinner();
  migrationSpinner.start(label);
  expectCommandOutput(executeCommand(command), `${label} failed.`);
  migrationSpinner.stop(`${label} done.`);
}

function runDatabaseMigrations() {
  intro("Apply D1 migrations");
  runMigration("pnpm run db:migrate:dev", "Running local D1 migrations");
  runMigration(
    "pnpm run db:migrate:remote:dev",
    "Running remote dev D1 migrations"
  );
  runMigration(
    "pnpm run db:migrate:prod",
    "Running remote production D1 migrations"
  );
  outro("D1 migrations complete.");
}

async function main() {
  expectCommandOutput(
    executeCommand("pnpm exec wrangler whoami"),
    "Error running wrangler whoami. Please run `wrangler login` first."
  );

  await configureWorkersAndDatabases();
  await updateDevVars();
  runDatabaseMigrations();

  spawnSync("pnpm", ["dev:web"], { stdio: "inherit" });
}

main().catch((error) => {
  fail(
    "Unexpected setup error.",
    error instanceof Error
      ? `${error.message}\n${error.stack ?? ""}`
      : String(error)
  );
});
