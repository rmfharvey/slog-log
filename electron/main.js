const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("path");
const fs = require("fs");
const https = require("https");
const http = require("http");

// ── Storage ──────────────────────────────────────────────────────────────────
// All data lives in JSON files under userData/activity-logger/

const dataDir = path.join(app.getPath("userData"), "activity-logger");

function ensureDataDir() {
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
}

function storageFilePath(key) {
  // Sanitize key for filesystem
  const safe = key.replace(/[^a-zA-Z0-9_-]/g, "_");
  return path.join(dataDir, `${safe}.json`);
}

function storageGet(key) {
  const fp = storageFilePath(key);
  if (!fs.existsSync(fp)) return null;
  try {
    const raw = fs.readFileSync(fp, "utf-8");
    return { key, value: raw };
  } catch {
    return null;
  }
}

function storageSet(key, value) {
  ensureDataDir();
  const fp = storageFilePath(key);
  fs.writeFileSync(fp, value, "utf-8");
  return { key, value };
}

function storageDelete(key) {
  const fp = storageFilePath(key);
  if (fs.existsSync(fp)) fs.unlinkSync(fp);
  return { key, deleted: true };
}

// ── Settings ─────────────────────────────────────────────────────────────────

const settingsPath = path.join(dataDir, "_settings.json");

function getSettings() {
  ensureDataDir();
  const defaults = {
    ollamaUrl: "http://127.0.0.1:11434",
    ollamaModel: "llama3.1:8b",
  };
  if (!fs.existsSync(settingsPath)) {
    fs.writeFileSync(settingsPath, JSON.stringify(defaults, null, 2));
    return defaults;
  }
  try {
    const saved = JSON.parse(fs.readFileSync(settingsPath, "utf-8"));
    // Merge with defaults to ensure new settings fields are present
    const settings = { ...defaults, ...saved };
    // Fix IPv6 issue on Windows: localhost resolves to ::1 but Ollama listens on 127.0.0.1
    if (settings.ollamaUrl && settings.ollamaUrl.includes("localhost")) {
      settings.ollamaUrl = settings.ollamaUrl.replace("localhost", "127.0.0.1");
    }
    return settings;
  } catch {
    return defaults;
  }
}

function saveSettings(settings) {
  ensureDataDir();
  fs.writeFileSync(settingsPath, JSON.stringify(settings, null, 2));
  return settings;
}

// ── HTTP helpers ─────────────────────────────────────────────────────────────

function httpRequest(url, options, body) {
  return new Promise((resolve, reject) => {
    const isHttps = url.startsWith("https");
    const mod = isHttps ? https : http;
    const parsed = new URL(url);

    const req = mod.request(
      {
        hostname: parsed.hostname,
        port: parsed.port || (isHttps ? 443 : 80),
        path: parsed.pathname + parsed.search,
        method: options.method || "POST",
        headers: options.headers || {},
      },
      (res) => {
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => {
          try {
            resolve({ status: res.statusCode, data: JSON.parse(data) });
          } catch {
            resolve({ status: res.statusCode, data });
          }
        });
      }
    );
    req.on("error", reject);
    if (body) req.write(body);
    req.end();
  });
}

// ── Ollama (local inference) ─────────────────────────────────────────────────

async function ollamaChat(system, userMessage) {
  const settings = getSettings();
  const url = `${settings.ollamaUrl}/api/chat`;

  const body = JSON.stringify({
    model: settings.ollamaModel,
    messages: [
      { role: "system", content: system },
      { role: "user", content: userMessage },
    ],
    stream: false,
    options: {
      temperature: 0.3,
      num_predict: 500,
    },
  });

  const res = await httpRequest(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  }, body);

  if (res.status !== 200) {
    throw new Error(`Ollama error ${res.status}: ${JSON.stringify(res.data)}`);
  }

  return res.data.message?.content || "";
}

async function ollamaHealth() {
  try {
    const settings = getSettings();
    console.log("[Ollama] Health check →", `${settings.ollamaUrl}/api/tags`);
    const res = await httpRequest(`${settings.ollamaUrl}/api/tags`, {
      method: "GET",
      headers: {},
    });
    console.log("[Ollama] Response status:", res.status, "models:", res.data?.models?.map(m => m.name));
    return {
      connected: res.status === 200,
      models: res.data?.models?.map((m) => m.name) || [],
    };
  } catch (e) {
    console.error("[Ollama] Health check failed:", e.message);
    return { connected: false, models: [] };
  }
}

// ── Claude API (analysis) ────────────────────────────────────────────────────

function getClaudeApiKey() {
  return process.env.ANTHROPIC_API_KEY || "";
}

async function claudeChat(system, userMessage, maxTokens = 1000) {
  const apiKey = getClaudeApiKey();
  if (!apiKey) {
    throw new Error("ANTHROPIC_API_KEY environment variable not set.");
  }

  const body = JSON.stringify({
    model: "claude-sonnet-4-20250514",
    max_tokens: maxTokens,
    system,
    messages: [{ role: "user", content: userMessage }],
  });

  const res = await httpRequest("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
  }, body);

  if (res.status !== 200) {
    throw new Error(`Claude API error ${res.status}: ${JSON.stringify(res.data?.error || res.data)}`);
  }

  const text = res.data.content
    ?.map((b) => (b.type === "text" ? b.text : ""))
    .filter(Boolean)
    .join("\n");

  if (!text) throw new Error("Empty response from Claude");
  return text;
}

// ── IPC Handlers ─────────────────────────────────────────────────────────────

function registerIPC() {
  // Storage
  ipcMain.handle("storage:get", (_, key) => storageGet(key));
  ipcMain.handle("storage:set", (_, key, value) => storageSet(key, value));
  ipcMain.handle("storage:delete", (_, key) => storageDelete(key));

  // Ollama (local LLM)
  ipcMain.handle("ollama:chat", async (_, system, userMessage) => {
    return await ollamaChat(system, userMessage);
  });
  ipcMain.handle("ollama:health", async () => {
    return await ollamaHealth();
  });

  // Claude (cloud LLM for analysis)
  ipcMain.handle("claude:chat", async (_, system, userMessage, maxTokens) => {
    return await claudeChat(system, userMessage, maxTokens);
  });
  ipcMain.handle("claude:hasKey", () => !!getClaudeApiKey());

  // Settings
  ipcMain.handle("settings:get", () => getSettings());
  ipcMain.handle("settings:save", (_, settings) => saveSettings(settings));
}

// ── Window ───────────────────────────────────────────────────────────────────

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 520,
    height: 850,
    minWidth: 400,
    minHeight: 600,
    backgroundColor: "#111",
    titleBarStyle: process.platform === "darwin" ? "hiddenInset" : "default",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // Load from built dist/ files if they exist, otherwise try dev server
  const distPath = path.join(__dirname, "..", "dist", "index.html");
  if (fs.existsSync(distPath) && !process.argv.includes("--dev")) {
    mainWindow.loadFile(distPath);
  } else {
    mainWindow.loadURL("http://localhost:5173");
  }

  // Open DevTools for debugging
  mainWindow.webContents.openDevTools({ mode: "detach" });
}

app.whenReady().then(() => {
  ensureDataDir();
  registerIPC();
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});