import { execSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { intro, outro, spinner } from "@clack/prompts";

const cliArgs = process.argv.slice(2);
const targetEnvArgIndex = cliArgs.indexOf("--env");
const targetEnv =
  targetEnvArgIndex >= 0 && cliArgs[targetEnvArgIndex + 1]
    ? cliArgs[targetEnvArgIndex + 1]
    : "prod";

const dbName = targetEnv === "dev" ? "web-db-1" : "dev-db1";
const wranglerEnvFlag = targetEnv === "dev" ? " --env dev" : "";
const wranglerRemoteFlags = `--remote${wranglerEnvFlag}`;

// Function to execute shell commands
function executeCommand(command: string) {
  try {
    return execSync(command, { encoding: "utf-8" });
  } catch (error: any) {
    return { error: true, message: error.stdout || error.stderr };
  }
}

// Check if the plans table already has data
function checkPlansTable() {
  const checkSpinner = spinner();
  checkSpinner.start("Checking if plans table has data...");

  try {
    const result = executeCommand(
      `pnpm exec wrangler d1 execute ${dbName} ${wranglerRemoteFlags} --command="SELECT COUNT(*) as count FROM plan"`
    );

    if (typeof result === "object" && result.error) {
      checkSpinner.stop("Error checking plans table.");
      console.error("\x1b[31mError:", result.message, "\x1b[0m");
      return false;
    }

    // Extract count value from output
    // Match numbers in output (in lines like "| 0     |")
    const outputStr = result as string;
    const countMatch = outputStr.match(/\|\s*(\d+)\s*\|/);
    const count = countMatch?.[1] ? Number.parseInt(countMatch[1], 10) : 0;

    if (count > 0) {
      checkSpinner.stop(
        `Plans table already has ${count} records. No changes needed.`
      );
      return false;
    }

    checkSpinner.stop(
      "Plans table is empty. Will proceed with initialization."
    );
    return true;
  } catch (error) {
    checkSpinner.stop("Error checking plans table.");
    console.error("\x1b[31mError:", error, "\x1b[0m");
    return false;
  }
}

// Initialize plans table data
function seedPlansTable() {
  const seedSpinner = spinner();
  seedSpinner.start("Initializing plans table data...");

  try {
    // Create temporary SQL file
    const sqlFilePath = path.join(process.cwd(), "temp-seed-plans.sql");
    const sqlContent = `
-- Insert FREE plan
INSERT INTO plan (id, name, monthlyCredits, price, yearlyPrice, createdAt, updatedAt)
VALUES (
    '${crypto.randomUUID()}',
    'FREE',
    1000000, -- 1M tokens
    0, -- $0/month
    0, -- $0/year
    (strftime('%s','now') * 1000),
    (strftime('%s','now') * 1000)
);

-- Insert PRO plan
INSERT INTO plan (id, name, monthlyCredits, price, yearlyPrice, createdAt, updatedAt)
VALUES (
    '${crypto.randomUUID()}',
    'PRO',
    10000000, -- 10M tokens
    1200, -- $12.00/month
    12000, -- $120.00/year ($10/month * 12 months)
    (strftime('%s','now') * 1000),
    (strftime('%s','now') * 1000)
);

-- Insert MAX plan
INSERT INTO plan (id, name, monthlyCredits, price, yearlyPrice, createdAt, updatedAt)
VALUES (
    '${crypto.randomUUID()}',
    'MAX',
    30000000, -- 30M tokens
    3000, -- $30.00/month
    30000, -- $300.00/year ($25/month * 12 months)
    (strftime('%s','now') * 1000),
    (strftime('%s','now') * 1000)
);
`;

    fs.writeFileSync(sqlFilePath, sqlContent);

    // Execute SQL file
    const result = executeCommand(
      `pnpm exec wrangler d1 execute ${dbName} ${wranglerRemoteFlags} --file=${sqlFilePath}`
    );

    // Delete temporary SQL file
    fs.unlinkSync(sqlFilePath);

    if (typeof result === "object" && result.error) {
      seedSpinner.stop("Error initializing plans table.");
      console.error("\x1b[31mError:", result.message, "\x1b[0m");
      return false;
    }

    // Verify data has been inserted
    const verifyResult = executeCommand(
      `pnpm exec wrangler d1 execute ${dbName} ${wranglerRemoteFlags} --command="SELECT * FROM plan"`
    );

    if (typeof verifyResult === "object" && verifyResult.error) {
      seedSpinner.stop("Error verifying plans table data.");
      console.error("\x1b[31mError:", verifyResult.message, "\x1b[0m");
      return false;
    }

    // Extract number of inserted records from output
    const outputStr = verifyResult as string;
    // Simple calculation of table rows (subtract header and separator lines)
    const tableLines = outputStr
      .split("\n")
      .filter((line) => line.trim().startsWith("|"));
    // Subtract header and separator lines (usually first 2 lines)
    const count = tableLines.length > 2 ? tableLines.length - 2 : 0;

    seedSpinner.stop(`Plans table initialized with ${count} records.`);
    return true;
  } catch (error) {
    seedSpinner.stop(`Error initializing plans table: ${error}`);
    console.error("\x1b[31mError:", error, "\x1b[0m");
    return false;
  }
}

function main() {
  intro(`Plans Table Initialization (${targetEnv})`);

  // Check if plans table already has data
  const shouldSeed = checkPlansTable();

  if (shouldSeed) {
    // Initialize plans table data
    const success = seedPlansTable();

    if (success) {
      outro("Plans table initialization completed successfully.");
    } else {
      outro("Plans table initialization failed.");
      process.exit(1);
    }
  } else {
    outro("No changes made to plans table.");
  }
}

main();
