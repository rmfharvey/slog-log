const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("api", {
  // Storage (JSON file-backed, replaces window.storage)
  storage: {
    get: (key) => ipcRenderer.invoke("storage:get", key),
    set: (key, value) => ipcRenderer.invoke("storage:set", key, value),
    delete: (key) => ipcRenderer.invoke("storage:delete", key),
  },

  // Ollama - local LLM for classification and refinement
  ollama: (system, userMessage) =>
    ipcRenderer.invoke("ollama:chat", system, userMessage),

  // Ollama health check
  ollamaHealth: () => ipcRenderer.invoke("ollama:health"),

  // Claude API - cloud LLM for analysis
  claude: (system, userMessage, maxTokens) =>
    ipcRenderer.invoke("claude:chat", system, userMessage, maxTokens),
  claudeHasKey: () => ipcRenderer.invoke("claude:hasKey"),

  // Settings
  getSettings: () => ipcRenderer.invoke("settings:get"),
  saveSettings: (settings) => ipcRenderer.invoke("settings:save", settings),
});
