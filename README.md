# Slog Log
## Log your daily slog

Desktop activity logger with local AI classification (Ollama) and optional Claude analysis. Built with Electron, React, and Vite.

## Prerequisites

- [Node.js](https://nodejs.org/) (v18 or later)
- [Git](https://git-scm.com/)

## Getting Started

```bash
git clone https://github.com/rmfharvey/slog-log.git
cd slog-log
npm install
```

### Run the app

```bash
npm start
```

This builds the frontend with Vite then launches Electron.

### Development mode (hot-reload)

```bash
npm run dev
```

Runs Vite dev server and Electron concurrently. Changes to files in `src/` will hot-reload in the app.

### Build a distributable

```bash
npm run build
```

Outputs a packaged app to the `release/` directory.

## Ollama Setup

1. Install Ollama from https://ollama.com
2. Pull a model: `ollama pull gemma3:12b` (or any model you prefer)
3. Make sure Ollama is running (visit http://localhost:11434 — should say "Ollama is running")
4. In the app's Settings tab, set the model name to match exactly what `ollama list` shows (e.g. `gemma3:12b`)

## Claude API Setup (optional)

1. Get an API key from https://console.anthropic.com
2. Store it as a system variable under ANTHROPIC_API_KEY

## Importing Data from Claude Artifact

1. In the web artifact, go to History → click "Export Data (JSON)"
2. Copy the output into a file like `export.json`
3. Run: `node import-from-claude.js export.json`
