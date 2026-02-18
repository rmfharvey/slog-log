#!/usr/bin/env node

/**
 * Import data from Claude artifact export into the desktop app.
 *
 * Usage:
 *   node import-from-claude.js <export-file.json> [--data-dir <path>]
 *
 * If --data-dir is not specified, it will use the default Electron userData path:
 *   macOS:   ~/Library/Application Support/activity-logger/activity-logger/
 *   Linux:   ~/.config/activity-logger/activity-logger/
 *   Windows: %APPDATA%/activity-logger/activity-logger/
 *
 * This will MERGE data — existing desktop entries are kept, new ones from the
 * export are added. Duplicates (same id) are skipped.
 */

const fs = require("fs");
const path = require("path");
const os = require("os");

// ── Resolve data directory ──────────────────────────────────────────────────

function getDefaultDataDir() {
  const platform = os.platform();
  const home = os.homedir();
  if (platform === "darwin") {
    return path.join(home, "Library", "Application Support", "activity-logger", "activity-logger");
  } else if (platform === "win32") {
    return path.join(process.env.APPDATA || path.join(home, "AppData", "Roaming"), "activity-logger", "activity-logger");
  } else {
    return path.join(home, ".config", "activity-logger", "activity-logger");
  }
}

// ── Parse args ──────────────────────────────────────────────────────────────

const args = process.argv.slice(2);
let exportFile = null;
let dataDir = null;

for (let i = 0; i < args.length; i++) {
  if (args[i] === "--data-dir" && args[i + 1]) {
    dataDir = args[++i];
  } else if (!exportFile) {
    exportFile = args[i];
  }
}

if (!exportFile) {
  console.error("Usage: node import-from-claude.js <export-file.json> [--data-dir <path>]");
  process.exit(1);
}

dataDir = dataDir || getDefaultDataDir();

// ── Read export ─────────────────────────────────────────────────────────────

console.log(`Reading export from: ${exportFile}`);
const raw = fs.readFileSync(exportFile, "utf-8");
const exportData = JSON.parse(raw);

console.log(`Target data dir: ${dataDir}`);
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
  console.log("  Created data directory.");
}

// ── Merge helper ────────────────────────────────────────────────────────────

function safeKey(key) {
  return key.replace(/[^a-zA-Z0-9_-]/g, "_");
}

function mergeArrayById(existing, incoming) {
  const ids = new Set(existing.map((e) => e.id));
  let added = 0;
  for (const item of incoming) {
    if (!ids.has(item.id)) {
      existing.push(item);
      added++;
    }
  }
  return { merged: existing, added };
}

// ── Import each key ─────────────────────────────────────────────────────────

const ARRAY_KEYS = [
  "activity-log-entries",
  "activity-log-todos",
  "activity-log-breaks",
  "activity-log-projects",
];

const SCALAR_KEYS = [
  "activity-log-analysis",
  "activity-log-working",
];

let totalChanges = 0;

for (const key of [...ARRAY_KEYS, ...SCALAR_KEYS]) {
  if (!(key in exportData)) {
    console.log(`  ${key}: not in export, skipping`);
    continue;
  }

  const filePath = path.join(dataDir, `${safeKey(key)}.json`);
  const incoming = exportData[key];

  if (ARRAY_KEYS.includes(key) && Array.isArray(incoming)) {
    // Merge arrays by id
    let existing = [];
    if (fs.existsSync(filePath)) {
      try {
        existing = JSON.parse(fs.readFileSync(filePath, "utf-8"));
        if (!Array.isArray(existing)) existing = [];
      } catch {
        existing = [];
      }
    }

    const { merged, added } = mergeArrayById(existing, incoming);

    // Sort entries by timestamp if applicable
    if (key === "activity-log-entries") {
      merged.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
    }

    fs.writeFileSync(filePath, JSON.stringify(merged), "utf-8");
    console.log(`  ${key}: ${added} new items added (${merged.length} total)`);
    totalChanges += added;
  } else {
    // Scalar value — overwrite with export
    fs.writeFileSync(filePath, JSON.stringify(incoming), "utf-8");
    console.log(`  ${key}: imported (overwritten)`);
    totalChanges++;
  }
}

console.log(`\nDone! ${totalChanges} changes applied.`);
console.log("Restart the desktop app to see the imported data.");
