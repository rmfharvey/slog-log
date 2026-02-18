import { useState, useEffect, useRef, useCallback } from "react";

const CATEGORIES = [
  { id: "work", label: "Work", color: "#E8590C", icon: "⚙" },
  { id: "personal", label: "Personal", color: "#2B8A3E", icon: "◉" },
  { id: "health", label: "Health", color: "#1971C2", icon: "♥" },
  { id: "learning", label: "Learning", color: "#9C36B5", icon: "◆" },
  { id: "errand", label: "Errand", color: "#E67700", icon: "→" },
  { id: "social", label: "Social", color: "#D6336C", icon: "●" },
  { id: "misc", label: "Misc", color: "#868E96", icon: "○" },
];

const CAT_MAP = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));

function formatTime(iso) {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function formatDuration(minutes) {
  if (minutes < 1) return "<1m";
  if (minutes < 60) return `${Math.round(minutes)}m`;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

function withDurations(dayEntries) {
  const sorted = [...dayEntries].sort(
    (a, b) => new Date(a.endTime || a.timestamp) - new Date(b.endTime || b.timestamp)
  );
  // Calculate duration from startTime to endTime for each entry
  // (duration represents time spent on THIS entry's activity)
  return sorted.map((entry, i) => {
    // Use explicit start/end times if available
    if (entry.startTime && entry.endTime) {
      const start = new Date(entry.startTime);
      const end = new Date(entry.endTime);
      const mins = (end - start) / 60000;
      return { ...entry, durationMin: mins > 0 ? mins : null };
    }
    // Fallback for old entries: calculate duration to next entry
    if (i < sorted.length - 1) {
      const curr = new Date(entry.timestamp);
      const next = new Date(sorted[i + 1].endTime || sorted[i + 1].timestamp);
      const mins = (next - curr) / 60000;
      return { ...entry, durationMin: mins > 0 ? mins : null };
    }
    return { ...entry, durationMin: null };
  });
}

function getCategoryTotals(dayEntries) {
  const totals = {};
  // First, handle entries with explicit start/end times
  dayEntries.forEach((entry) => {
    if (entry.startTime && entry.endTime) {
      const start = new Date(entry.startTime);
      const end = new Date(entry.endTime);
      const mins = (end - start) / 60000;
      if (mins > 0) {
        totals[entry.category] = (totals[entry.category] || 0) + mins;
      }
    }
  });
  // Fallback: for old entries without start/end, calculate from consecutive timestamps
  const oldEntries = dayEntries.filter((e) => !e.startTime || !e.endTime);
  if (oldEntries.length > 1) {
    const sorted = [...oldEntries].sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
    sorted.forEach((entry, i) => {
      if (i === sorted.length - 1) return;
      const curr = new Date(entry.timestamp);
      const next = new Date(sorted[i + 1].timestamp);
      const mins = (next - curr) / 60000;
      if (mins > 0) {
        totals[entry.category] = (totals[entry.category] || 0) + mins;
      }
    });
  }
  return totals;
}

function getProjectTotals(dayEntries) {
  const totals = {};
  // First, handle entries with explicit start/end times
  dayEntries.forEach((entry) => {
    if (entry.startTime && entry.endTime) {
      const start = new Date(entry.startTime);
      const end = new Date(entry.endTime);
      const mins = (end - start) / 60000;
      if (mins > 0) {
        const pid = entry.projectId || "misc";
        totals[pid] = (totals[pid] || 0) + mins;
      }
    }
  });
  // Fallback: for old entries without start/end, calculate from consecutive timestamps
  const oldEntries = dayEntries.filter((e) => !e.startTime || !e.endTime);
  if (oldEntries.length > 1) {
    const sorted = [...oldEntries].sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
    sorted.forEach((entry, i) => {
      if (i === sorted.length - 1) return;
      const curr = new Date(entry.timestamp);
      const next = new Date(sorted[i + 1].timestamp);
      const mins = (next - curr) / 60000;
      if (mins > 0) {
        const pid = entry.projectId || "misc";
        totals[pid] = (totals[pid] || 0) + mins;
      }
    });
  }
  return totals;
}

function formatDate(iso) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
}

function groupByDate(entries) {
  const groups = {};
  entries.forEach((e) => {
    const key = new Date(e.endTime || e.timestamp).toDateString();
    if (!groups[key]) groups[key] = [];
    groups[key].push(e);
  });
  return Object.entries(groups).sort((a, b) => new Date(b[0]) - new Date(a[0]));
}

function PieChart({ data, size = 140 }) {
  const total = data.reduce((sum, d) => sum + d.value, 0);
  if (total === 0) return null;

  const radius = size / 2;
  const innerRadius = radius * 0.6;
  let cumulative = 0;

  const slices = data.map((d) => {
    const startAngle = (cumulative / total) * 2 * Math.PI - Math.PI / 2;
    cumulative += d.value;
    const endAngle = (cumulative / total) * 2 * Math.PI - Math.PI / 2;

    const x1 = radius + radius * Math.cos(startAngle);
    const y1 = radius + radius * Math.sin(startAngle);
    const x2 = radius + radius * Math.cos(endAngle);
    const y2 = radius + radius * Math.sin(endAngle);
    const ix1 = radius + innerRadius * Math.cos(startAngle);
    const iy1 = radius + innerRadius * Math.sin(startAngle);
    const ix2 = radius + innerRadius * Math.cos(endAngle);
    const iy2 = radius + innerRadius * Math.sin(endAngle);

    const largeArc = d.value / total > 0.5 ? 1 : 0;
    const path = `M ${ix1} ${iy1} L ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2} L ${ix2} ${iy2} A ${innerRadius} ${innerRadius} 0 ${largeArc} 0 ${ix1} ${iy1}`;

    return { ...d, path };
  });

  return (
    <svg width={size} height={size} style={{ display: "block" }}>
      {slices.map((slice, i) => (
        <path key={i} d={slice.path} fill={slice.color} stroke="#0d0d0d" strokeWidth="1">
          <title>{slice.label}: {formatDuration(slice.value)}</title>
        </path>
      ))}
    </svg>
  );
}

function generateAnalysisText(entries) {
  if (entries.length === 0) return "No entries to analyze.";
  const sorted = [...entries].sort((a, b) => new Date(a.endTime || a.timestamp) - new Date(b.endTime || b.timestamp));
  const groups = groupByDate(sorted);
  let text = "## My Activity Log\n\n";
  text += "Each entry shows start-end times and duration for the activity.\n\n";
  groups.forEach(([dateStr, items]) => {
    const d = new Date(dateStr);
    text += `### ${d.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric", year: "numeric" })}\n`;
    const enriched = withDurations(items);
    enriched.forEach((e) => {
      const timeRange = e.startTime && e.endTime
        ? `${formatTime(e.startTime)}-${formatTime(e.endTime)}`
        : formatTime(e.endTime || e.timestamp);
      const cat = CAT_MAP[e.category]?.label || e.category;
      const dur = e.durationMin != null ? ` (${formatDuration(e.durationMin)})` : "";
      text += `- ${timeRange} [${cat}]${dur} ${e.text}\n`;
    });
    const totals = getCategoryTotals(items);
    if (Object.keys(totals).length > 0) {
      text += `  Day totals: ${Object.entries(totals)
        .sort((a, b) => b[1] - a[1])
        .map(([cat, mins]) => `${CAT_MAP[cat]?.label || cat}: ${formatDuration(mins)}`)
        .join(", ")}\n`;
    }
    text += "\n";
  });
  text += "---\nAnalyze this. Where is my time going? What am I neglecting? What patterns do you see? What should I change?\n";
  return text;
}

// ── Main Component ───────────────────────────────────────────────────────────

export default function App() {
  const [entries, setEntries] = useState([]);
  const [input, setInput] = useState("");
  const [selectedCat, setSelectedCat] = useState("work");
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState("log");
  const [editingId, setEditingId] = useState(null);
  const [editText, setEditText] = useState("");
  const [recatId, setRecatId] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState(null);
  const [todos, setTodos] = useState([]);
  const [todoFilters, setTodoFilters] = useState(new Set(CATEGORIES.map((c) => c.id)));
  const [hoveredTodoId, setHoveredTodoId] = useState(null);
  const [recatTodoId, setRecatTodoId] = useState(null);
  const [reassignProjectId, setReassignProjectId] = useState(null);
  const [editingTodoDescId, setEditingTodoDescId] = useState(null);
  const [editTodoDesc, setEditTodoDesc] = useState("");
  const [isWorking, setIsWorking] = useState(false);
  const [breaks, setBreaks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [editingProjectId, setEditingProjectId] = useState(null);
  const [editingProjectDescId, setEditingProjectDescId] = useState(null);
  const [editProjectDesc, setEditProjectDesc] = useState("");
  const [colorPickerProjectId, setColorPickerProjectId] = useState(null);
  const [newProjectName, setNewProjectName] = useState("");
  const [newProjectDesc, setNewProjectDesc] = useState("");
  const [logDate, setLogDate] = useState(new Date());
  const [editingTimeId, setEditingTimeId] = useState(null);
  const [editStartTime, setEditStartTime] = useState("");
  const [editEndTime, setEditEndTime] = useState("");
  const [reclassifying, setReclassifying] = useState(false);
  const [reclassifyProgress, setReclassifyProgress] = useState("");

  // Settings state
  const [settings, setSettings] = useState({ ollamaUrl: "http://localhost:11434", ollamaModel: "llama3.1:8b" });
  const [ollamaStatus, setOllamaStatus] = useState({ connected: false, models: [] });
  const [claudeHasKey, setClaudeHasKey] = useState(false);
  const [settingsOllamaModel, setSettingsOllamaModel] = useState("");

  const inputRef = useRef(null);

  useEffect(() => {
    const style = document.createElement("style");
    style.textContent = `
      @keyframes spin { to { transform: rotate(360deg); } }
      @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.5; } }
    `;
    document.head.appendChild(style);
    return () => style.remove();
  }, []);

  // ── Storage helpers (all go through preload IPC) ─────────────────────────

  const loadEntries = useCallback(async () => {
    try {
      const result = await window.api.storage.get("activity-log-entries");
      if (result?.value) setEntries(JSON.parse(result.value));
    } catch (e) {}
    try {
      const a = await window.api.storage.get("activity-log-analysis");
      if (a?.value) setAnalysis(JSON.parse(a.value));
    } catch (e) {}
    try {
      const t = await window.api.storage.get("activity-log-todos");
      if (t?.value) setTodos(JSON.parse(t.value));
    } catch (e) {}
    try {
      const w = await window.api.storage.get("activity-log-working");
      if (w?.value) setIsWorking(JSON.parse(w.value));
    } catch (e) {}
    try {
      const b = await window.api.storage.get("activity-log-breaks");
      if (b?.value) setBreaks(JSON.parse(b.value));
    } catch (e) {}
    try {
      const p = await window.api.storage.get("activity-log-projects");
      if (p?.value) setProjects(JSON.parse(p.value));
    } catch (e) {}
    setLoading(false);
  }, []);

  useEffect(() => {
    loadEntries();
  }, [loadEntries]);

  // Load settings and check Ollama/Claude on startup
  useEffect(() => {
    (async () => {
      try {
        const s = await window.api.getSettings();
        setSettings(s);
        setSettingsOllamaModel(s.ollamaModel || "llama3.1:8b");
      } catch (e) {}
      try {
        const health = await window.api.ollamaHealth();
        console.log("[Ollama health]", health);
        setOllamaStatus(health);
      } catch (e) {
        console.error("[Ollama health error]", e);
      }
      try {
        const hasKey = await window.api.claudeHasKey();
        setClaudeHasKey(hasKey);
      } catch (e) {}
    })();
  }, []);

  const saveEntries = async (newEntries) => {
    setEntries(newEntries);
    try { await window.api.storage.set("activity-log-entries", JSON.stringify(newEntries)); } catch (e) {}
  };

  const saveTodos = async (newTodos) => {
    setTodos(newTodos);
    try { await window.api.storage.set("activity-log-todos", JSON.stringify(newTodos)); } catch (e) {}
  };

  const saveProjects = async (newProjects) => {
    setProjects(newProjects);
    try { await window.api.storage.set("activity-log-projects", JSON.stringify(newProjects)); } catch (e) {}
  };

  // ── Project CRUD ─────────────────────────────────────────────────────────

  const PROJECT_COLORS = ["#8B5CF6", "#E8590C", "#2B8A3E", "#1971C2", "#9C36B5", "#E67700", "#D6336C", "#0CA678", "#F59F00", "#868E96"];

  const addProject = async () => {
    if (!newProjectName.trim()) return;
    const proj = {
      id: "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      name: newProjectName.trim(),
      description: newProjectDesc.trim(),
      status: "active",
      color: PROJECT_COLORS[projects.length % PROJECT_COLORS.length],
    };
    await saveProjects([proj, ...projects]);
    setNewProjectName("");
    setNewProjectDesc("");
  };

  const updateProject = async (id, updates) => {
    await saveProjects(projects.map((p) => (p.id === id ? { ...p, ...updates } : p)));
  };

  const deleteProject = async (id) => {
    await saveProjects(projects.filter((p) => p.id !== id));
    const updatedEntries = entries.map((e) => (e.projectId === id ? { ...e, projectId: "misc" } : e));
    await saveEntries(updatedEntries);
    const updatedTodos = todos.map((t) => (t.projectId === id ? { ...t, projectId: "misc" } : t));
    await saveTodos(updatedTodos);
  };

  // ── Ollama: Project Classification ───────────────────────────────────────

  const classifyProject = async (itemId, itemText, itemType) => {
    const activeProjects = projects.filter((p) => p.status === "active");
    if (activeProjects.length === 0 || !ollamaStatus.connected) return;
    try {
      const projectList = activeProjects
        .map((p) => `- ID: ${p.id} | Name: "${p.name}" | Description: "${p.description || "none"}"`)
        .join("\n");

      const system = `You classify activity log entries and todos into projects. Return ONLY a JSON object: {"projectId":"..."} where projectId is the ID of the best matching project, or "misc" if none match well. Be reasonable - if the text plausibly relates to a project, assign it. Only use "misc" when it truly doesn't fit any project.`;
      const userMsg = `Classify this ${itemType}:\n"${itemText}"\n\nAvailable projects:\n${projectList}`;

      const text = await window.api.ollama(system, userMsg);
      const parsed = JSON.parse(text.replace(/```json|```/g, "").trim());
      const pid = parsed.projectId || "misc";

      if (itemType === "entry") {
        setEntries((prev) => {
          const updated = prev.map((e) => (e.id === itemId ? { ...e, projectId: pid } : e));
          window.api.storage.set("activity-log-entries", JSON.stringify(updated)).catch(() => {});
          return updated;
        });
      } else {
        setTodos((prev) => {
          const updated = prev.map((t) => (t.id === itemId ? { ...t, projectId: pid } : t));
          window.api.storage.set("activity-log-todos", JSON.stringify(updated)).catch(() => {});
          return updated;
        });
      }
    } catch (e) {
      console.error("Project classification failed:", e);
    }
  };

  // ── Ollama: Batch Reclassify ─────────────────────────────────────────────

  const batchReclassify = async (since) => {
    const activeProjects = projects.filter((p) => p.status === "active");
    if (activeProjects.length === 0 || !ollamaStatus.connected) return;
    setReclassifying(true);

    const projectList = activeProjects
      .map((p) => `- ID: ${p.id} | Name: "${p.name}" | Description: "${p.description || "none"}"`)
      .join("\n");

    const cutoff = since ? new Date(since).getTime() : 0;
    const targetEntries = entries.filter((e) => new Date(e.timestamp).getTime() >= cutoff);
    const targetTodos = todos.filter((t) => new Date(t.createdAt).getTime() >= cutoff);
    const items = [
      ...targetEntries.map((e) => ({ id: e.id, text: e.text, type: "entry" })),
      ...targetTodos.map((t) => ({ id: t.id, text: `${t.text}${t.description ? " - " + t.description : ""}`, type: "todo" })),
    ];

    if (items.length === 0) { setReclassifying(false); return; }
    setReclassifyProgress(`Classifying ${items.length} items...`);

    try {
      const itemList = items.map((it, i) => `${i}. [${it.type}] "${it.text}"`).join("\n");

      const system = `You classify activity log items into projects. Return ONLY a JSON array of objects: [{"index":0,"projectId":"..."},...]  where index matches the item number and projectId is the best matching project ID or "misc". Be reasonable - assign to a project if the text plausibly relates. Only use "misc" when it truly doesn't fit.`;
      const userMsg = `Classify each item:\n\n${itemList}\n\nAvailable projects:\n${projectList}`;

      const text = await window.api.ollama(system, userMsg);
      const results = JSON.parse(text.replace(/```json|```/g, "").trim());

      const entryUpdates = {};
      const todoUpdates = {};
      results.forEach((r) => {
        const item = items[r.index];
        if (!item) return;
        const pid = r.projectId || "misc";
        if (item.type === "entry") entryUpdates[item.id] = pid;
        else todoUpdates[item.id] = pid;
      });

      if (Object.keys(entryUpdates).length > 0) {
        setEntries((prev) => {
          const updated = prev.map((e) => entryUpdates[e.id] ? { ...e, projectId: entryUpdates[e.id] } : e);
          window.api.storage.set("activity-log-entries", JSON.stringify(updated)).catch(() => {});
          return updated;
        });
      }
      if (Object.keys(todoUpdates).length > 0) {
        setTodos((prev) => {
          const updated = prev.map((t) => todoUpdates[t.id] ? { ...t, projectId: todoUpdates[t.id] } : t);
          window.api.storage.set("activity-log-todos", JSON.stringify(updated)).catch(() => {});
          return updated;
        });
      }

      setReclassifyProgress(`Done! Classified ${items.length} items.`);
      setTimeout(() => setReclassifyProgress(""), 3000);
    } catch (e) {
      console.error("Batch classification failed:", e);
      setReclassifyProgress("Classification failed. Check Ollama connection.");
      setTimeout(() => setReclassifyProgress(""), 3000);
    }
    setReclassifying(false);
  };

  // ── Ollama: TODO Refinement ──────────────────────────────────────────────

  const refineTodo = async (todoId, rawText, category, recentEntries) => {
    if (!ollamaStatus.connected) return;
    try {
      const context = recentEntries
        .slice(0, 10)
        .map((e) => `${formatTime(e.timestamp)} [${CAT_MAP[e.category]?.label}] ${e.text}`)
        .join("\n");

      const system = `You clean up raw TODO items from an activity log. Return ONLY valid JSON, no markdown fences. Format: {"title":"...","description":"..."}. Title: concise, grammatically correct, proper capitalization, imperative mood (e.g. "Review Q3 budget report"). Max 8 words. Description: 1-2 sentences expanding on what needs to happen based on the surrounding activity context. Be specific and actionable.`;
      const userMsg = `Raw TODO: "${rawText}"\nCategory: ${CAT_MAP[category]?.label}\n\nRecent activity context:\n${context}`;

      const text = await window.api.ollama(system, userMsg);
      const parsed = JSON.parse(text.replace(/```json|```/g, "").trim());
      if (parsed.title) {
        setTodos((prev) => {
          const updated = prev.map((t) =>
            t.id === todoId ? { ...t, text: parsed.title, description: parsed.description || "" } : t
          );
          window.api.storage.set("activity-log-todos", JSON.stringify(updated)).catch(() => {});
          return updated;
        });
      }
    } catch (e) {
      console.error("Todo refinement failed:", e);
    }
  };

  // ── Claude: Analysis ─────────────────────────────────────────────────────

  const runAnalysis = async () => {
    if (entries.length === 0) return;
    setAnalyzing(true);
    setAnalysisError(null);
    setView("analysis");
    try {
      let logText = generateAnalysisText(entries);
      const openTodos = todos.filter((t) => !t.done);
      if (openTodos.length > 0) {
        logText += "\n## Open TODO Items\n";
        openTodos.forEach((t) => {
          logText += `- [${CAT_MAP[t.category]?.label || t.category}] ${t.text}\n`;
        });
        logText += "\n";
      }

      const system = `You are an executive coach and productivity analyst. The user gives you their raw activity log with durations (time spent on each activity, computed as gap between consecutive entries since they log at the end of each activity), plus any open TODO items. Give a sharp, honest, no-fluff analysis. Be direct — call out how much time is going to each category, whether that allocation makes sense, what they're neglecting, patterns in productive vs unproductive periods, context-switching costs, whether their open TODOs are being addressed or ignored, and specific actionable recommendations. Use short paragraphs, not bullet lists. Keep it under 600 words. Don't be nice for the sake of being nice.`;

      const text = await window.api.claude(system, logText, 1000);
      const result = { text, timestamp: new Date().toISOString(), entryCount: entries.length };
      setAnalysis(result);
      await window.api.storage.set("activity-log-analysis", JSON.stringify(result));
    } catch (e) {
      setAnalysisError("Analysis failed: " + e.message);
    }
    setAnalyzing(false);
  };

  // ── Entry management ─────────────────────────────────────────────────────

  const parseLeadingTime = (raw) => {
    const m = raw.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*:\s*/i);
    if (!m) return { text: raw, timestamp: new Date() };
    let hours = parseInt(m[1], 10);
    const minutes = m[2] ? parseInt(m[2], 10) : 0;
    const meridiem = m[3]?.toLowerCase();
    if (meridiem === "pm" && hours < 12) hours += 12;
    if (meridiem === "am" && hours === 12) hours = 0;
    if (!meridiem && hours >= 1 && hours <= 7) hours += 12;
    const ts = new Date();
    ts.setHours(hours, minutes, 0, 0);
    return { text: raw.replace(m[0], "").trim(), timestamp: ts };
  };

  const parseTodo = (text) => {
    const m = text.match(/\bTODO\b[:\s]*/i);
    if (!m) return { isTodo: false, cleanText: text, todoText: null };
    const todoText = text.slice(m.index + m[0].length).trim();
    const beforeTodo = text.slice(0, m.index).trim();
    return { isTodo: true, cleanText: beforeTodo, todoText: todoText || beforeTodo || text };
  };

  const clockIn = async () => {
    const now = new Date().toISOString();
    const updatedBreaks = breaks.map((b) => (!b.end ? { ...b, end: now } : b));
    setIsWorking(true);
    setBreaks(updatedBreaks);
    await Promise.all([
      window.api.storage.set("activity-log-working", "true"),
      window.api.storage.set("activity-log-breaks", JSON.stringify(updatedBreaks)),
    ]).catch(() => {});
  };

  const clockOut = async () => {
    const now = new Date().toISOString();
    const updatedBreaks = [...breaks, { start: now, end: null }];
    setIsWorking(false);
    setBreaks(updatedBreaks);
    await Promise.all([
      window.api.storage.set("activity-log-working", "false"),
      window.api.storage.set("activity-log-breaks", JSON.stringify(updatedBreaks)),
    ]).catch(() => {});
  };

  const toggleWorking = () => {
    if (isWorking) clockOut();
    else clockIn();
  };

  // Helper to find the most recent clock-in time (when working state went from not-working to working)
  const getLastClockInTime = () => {
    // Find the most recent break that has ended (end = clock-in time)
    const endedBreaks = breaks.filter((b) => b.end);
    if (endedBreaks.length === 0) return null;
    // Sort by end time descending and get the most recent
    const sorted = [...endedBreaks].sort((a, b) => new Date(b.end) - new Date(a.end));
    return sorted[0].end;
  };

  // Helper to find the previous entry's end time
  const getPreviousEntryEndTime = (beforeTime) => {
    const beforeMs = new Date(beforeTime).getTime();
    const previous = entries
      .filter((e) => {
        const entryEndTime = e.endTime || e.timestamp;
        return new Date(entryEndTime).getTime() < beforeMs;
      })
      .sort((a, b) => new Date(b.endTime || b.timestamp) - new Date(a.endTime || a.timestamp));
    if (previous.length === 0) return null;
    return previous[0].endTime || previous[0].timestamp;
  };

  // Compute start time: max(previous_entry_end, last_clock_in)
  const computeStartTime = (endTime) => {
    const prevEndTime = getPreviousEntryEndTime(endTime);
    const lastClockIn = getLastClockInTime();

    const candidates = [];
    if (prevEndTime) candidates.push(new Date(prevEndTime));
    if (lastClockIn) candidates.push(new Date(lastClockIn));

    if (candidates.length === 0) return null;

    // Return the most recent one (max)
    const maxTime = new Date(Math.max(...candidates.map((d) => d.getTime())));
    return maxTime.toISOString();
  };

  const addEntry = async () => {
    if (!input.trim()) return;
    const lower = input.trim().toLowerCase();
    if (lower === "start work" || lower === "clock in") {
      await clockIn(); setInput(""); inputRef.current?.focus(); return;
    }
    if (lower === "end work" || lower === "stop work" || lower === "clock out") {
      await clockOut(); setInput(""); inputRef.current?.focus(); return;
    }

    const { text, timestamp } = parseLeadingTime(input.trim());
    if (!text) return;
    const { isTodo, cleanText, todoText } = parseTodo(text);
    const shouldLog = !isTodo || cleanText.length > 0;

    const endTime = timestamp.toISOString();
    const startTime = computeStartTime(endTime);

    const entry = shouldLog ? {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      text: cleanText,
      category: selectedCat,
      timestamp: endTime, // Keep for backwards compatibility
      startTime: startTime,
      endTime: endTime,
    } : null;

    let newTodos = todos;
    let newTodoId = null;
    if (isTodo && todoText) {
      newTodoId = "t" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const todo = {
        id: newTodoId,
        text: todoText,
        description: "",
        category: selectedCat,
        createdAt: new Date().toISOString(),
        done: false,
      };
      newTodos = [todo, ...todos];
    }

    const updatedEntries = entry ? [entry, ...entries] : entries;
    if (entry) setEntries(updatedEntries);
    if (newTodos !== todos) setTodos(newTodos);

    try {
      const saves = [];
      if (entry) saves.push(window.api.storage.set("activity-log-entries", JSON.stringify(updatedEntries)));
      if (newTodos !== todos) saves.push(window.api.storage.set("activity-log-todos", JSON.stringify(newTodos)));
      await Promise.all(saves);
    } catch (e) {
      console.error("Failed to save:", e);
    }

    // Fire background AI tasks (Ollama)
    if (newTodoId && todoText) {
      refineTodo(newTodoId, todoText, selectedCat, updatedEntries);
      classifyProject(newTodoId, todoText, "todo");
    }
    if (entry) {
      classifyProject(entry.id, cleanText, "entry");
    }

    setInput("");
    inputRef.current?.focus();
  };

  const deleteEntry = async (id) => { await saveEntries(entries.filter((e) => e.id !== id)); };

  const startEdit = (entry) => { setEditingId(entry.id); setEditText(entry.text); };

  const saveEdit = async (id) => {
    const updated = entries.map((e) => (e.id === id ? { ...e, text: editText } : e));
    await saveEntries(updated);
    setEditingId(null);
    setEditText("");
  };

  const toDateTimeLocal = (isoStr) => {
    const d = new Date(isoStr);
    const pad = (n) => n.toString().padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const startEditTime = (entry) => {
    setEditingTimeId(entry.id);
    setEditEndTime(toDateTimeLocal(entry.endTime || entry.timestamp));
    setEditStartTime(entry.startTime ? toDateTimeLocal(entry.startTime) : "");
  };

  const saveTimeEdit = async () => {
    const entry = entries.find((e) => e.id === editingTimeId);
    if (!entry) { setEditingTimeId(null); return; }
    let updated = [...entries];
    const newStartTime = editStartTime ? new Date(editStartTime) : null;
    const newEndTime = editEndTime ? new Date(editEndTime) : null;

    if (newEndTime && !isNaN(newEndTime)) {
      updated = updated.map((e) => e.id === editingTimeId ? {
        ...e,
        timestamp: newEndTime.toISOString(),
        endTime: newEndTime.toISOString(),
        startTime: newStartTime && !isNaN(newStartTime) ? newStartTime.toISOString() : e.startTime,
      } : e);
    } else if (newStartTime && !isNaN(newStartTime)) {
      updated = updated.map((e) => e.id === editingTimeId ? {
        ...e,
        startTime: newStartTime.toISOString(),
      } : e);
    }
    await saveEntries(updated);
    setEditingTimeId(null);
  };

  const getEditDurationPreview = () => {
    if (!editStartTime || !editEndTime) return null;
    const start = new Date(editStartTime);
    const end = new Date(editEndTime);
    if (isNaN(start) || isNaN(end)) return null;
    const mins = (end - start) / 60000;
    return mins > 0 ? formatDuration(mins) : null;
  };

  const renderTimeEditor = (entry) => {
    const isEditing = editingTimeId === entry.id;
    const hasTimeRange = entry.startTime && entry.endTime;
    return (
      <div style={{ display: "inline-flex", alignItems: "center", gap: 6, position: "relative" }}>
        <span
          style={{ ...styles.entryTime, cursor: "pointer", borderBottom: "1px dashed #333" }}
          onClick={(e) => { e.stopPropagation(); startEditTime(entry); }}
          title="Click to edit times"
        >
          {hasTimeRange
            ? `${formatTime(entry.startTime)} - ${formatTime(entry.endTime)}`
            : formatTime(entry.endTime || entry.timestamp)}
        </span>
        {entry.durationMin != null && (
          <span
            style={{ ...styles.durationTag, cursor: "pointer" }}
            onClick={(e) => { e.stopPropagation(); startEditTime(entry); }}
            title="Click to edit times"
          >
            {formatDuration(entry.durationMin)}
          </span>
        )}
        {isEditing && (
          <div style={styles.timeEditPopup} onClick={(e) => e.stopPropagation()}>
            <div style={{ fontSize: 11, color: "#888", marginBottom: 6, fontWeight: 600 }}>Edit times</div>
            {editStartTime ? (
              <label style={styles.timeEditRow}>
                <span style={{ color: "#888", fontSize: 11, width: 36 }}>Start</span>
                <input type="datetime-local" value={editStartTime} onChange={(e) => setEditStartTime(e.target.value)} style={styles.timeInput} />
              </label>
            ) : (
              <div style={{ color: "#555", fontSize: 11, marginBottom: 4 }}>First entry — no start time</div>
            )}
            <label style={styles.timeEditRow}>
              <span style={{ color: "#888", fontSize: 11, width: 36 }}>End</span>
              <input type="datetime-local" value={editEndTime} onChange={(e) => setEditEndTime(e.target.value)} style={styles.timeInput} />
            </label>
            {getEditDurationPreview() && (
              <div style={{ fontSize: 11, color: "#8B5CF6", marginTop: 4 }}>
                Duration: {getEditDurationPreview()}
              </div>
            )}
            <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
              <button onClick={saveTimeEdit} style={{ ...styles.analyzeBtn, padding: "4px 12px", fontSize: 11 }}>Save</button>
              <button onClick={() => setEditingTimeId(null)} style={{ ...styles.deleteBtn, position: "static", opacity: 1, fontSize: 11 }}>Cancel</button>
            </div>
          </div>
        )}
      </div>
    );
  };

  const recategorize = async (id, newCat) => {
    await saveEntries(entries.map((e) => (e.id === id ? { ...e, category: newCat } : e)));
    setRecatId(null);
  };

  const recategorizeTodo = async (id, newCat) => {
    await saveTodos(todos.map((t) => (t.id === id ? { ...t, category: newCat } : t)));
    setRecatTodoId(null);
  };

  const reassignProject = async (itemId, newProjectId) => {
    // Try entries first
    const isEntry = entries.some((e) => e.id === itemId);
    if (isEntry) {
      await saveEntries(entries.map((e) => (e.id === itemId ? { ...e, projectId: newProjectId } : e)));
    } else {
      await saveTodos(todos.map((t) => (t.id === itemId ? { ...t, projectId: newProjectId } : t)));
    }
    setReassignProjectId(null);
  };

  const startEditTodoDesc = (todo) => { setEditingTodoDescId(todo.id); setEditTodoDesc(todo.description || ""); };

  const saveTodoDesc = async (id) => {
    await saveTodos(todos.map((t) => (t.id === id ? { ...t, description: editTodoDesc } : t)));
    setEditingTodoDescId(null);
  };

  const toggleTodo = async (id) => { await saveTodos(todos.map((t) => (t.id === id ? { ...t, done: !t.done } : t))); };
  const deleteTodo = async (id) => { await saveTodos(todos.filter((t) => t.id !== id)); };

  const toggleTodoFilter = (catId) => {
    setTodoFilters((prev) => {
      const next = new Set(prev);
      if (next.has(catId)) next.delete(catId); else next.add(catId);
      return next;
    });
  };

  const filteredTodos = todos.filter((t) => todoFilters.has(t.category));
  const openTodoCount = todos.filter((t) => !t.done).length;

  const clearAll = async () => {
    if (entries.length === 0) return;
    await saveEntries([]);
  };

  const getProjectName = (projectId) => {
    if (!projectId || projectId === "misc") return "Miscellaneous";
    const proj = projects.find((p) => p.id === projectId);
    return proj ? proj.name : "Miscellaneous";
  };

  const getProjectColor = (projectId) => {
    if (!projectId || projectId === "misc") return "#555";
    const proj = projects.find((p) => p.id === projectId);
    return proj?.color || "#8B5CF6";
  };

  // ── Settings handlers ────────────────────────────────────────────────────

  const handleSaveSettings = async () => {
    const newSettings = {
      ...settings,
      ollamaModel: settingsOllamaModel || "llama3.1:8b",
    };
    await window.api.saveSettings(newSettings);
    setSettings(newSettings);
    // Re-check Ollama
    try {
      const health = await window.api.ollamaHealth();
      setOllamaStatus(health);
    } catch (e) {}
  };

  // ── Project tag with click-to-reassign ─────────────────────────────────

  const renderProjectTag = (itemId, projectId) => {
    const activeProjects = projects.filter((p) => p.status === "active");
    if (activeProjects.length === 0 && (!projectId || projectId === "misc")) return null;
    const hasProject = projectId && projectId !== "misc";
    return (
      <span style={{ position: "relative", display: "inline-flex" }}>
        <span
          onClick={(e) => { e.stopPropagation(); setReassignProjectId(reassignProjectId === itemId ? null : itemId); }}
          style={{
            ...styles.projectTag,
            color: hasProject ? getProjectColor(projectId) : "#444",
            cursor: "pointer",
            borderStyle: hasProject ? "solid" : "dashed",
          }}
          title={hasProject ? "Click to reassign project" : "Click to assign project"}
        >
          {hasProject ? getProjectName(projectId) : "+ project"}
        </span>
        {reassignProjectId === itemId && (
          <div style={{ ...styles.recatPopup, left: 0, top: "100%", marginTop: 4, flexDirection: "column", minWidth: 140 }}>
            <button
              onClick={(e) => { e.stopPropagation(); reassignProject(itemId, "misc"); }}
              style={{ ...styles.recatOptionWide, background: !hasProject ? "#33333344" : "transparent" }}
            >
              <span style={{ color: "#555" }}>○</span> Miscellaneous
            </button>
            {activeProjects.map((p) => (
              <button
                key={p.id}
                onClick={(e) => { e.stopPropagation(); reassignProject(itemId, p.id); }}
                style={{ ...styles.recatOptionWide, background: projectId === p.id ? "#8B5CF622" : "transparent" }}
              >
                <span style={{ color: "#8B5CF6" }}>●</span> {p.name}
              </button>
            ))}
          </div>
        )}
      </span>
    );
  };

  // ── Derived data ─────────────────────────────────────────────────────────

  const isToday = logDate.toDateString() === new Date().toDateString();
  const logDateStr = logDate.toDateString();
  const logDateEntries = entries.filter(
    (e) => new Date(e.endTime || e.timestamp).toDateString() === logDateStr
  );
  const logDateEnriched = withDurations(logDateEntries).sort(
    (a, b) => new Date(b.endTime || b.timestamp) - new Date(a.endTime || a.timestamp)
  );
  const logDateCatTotals = getCategoryTotals(logDateEntries);
  const logDateTotalMin = Object.values(logDateCatTotals).reduce((s, v) => s + v, 0);

  const shiftLogDate = (days) => {
    const d = new Date(logDate);
    d.setDate(d.getDate() + days);
    if (d <= new Date()) setLogDate(d);
  };

  const formatLogDate = () => {
    if (isToday) return "Today";
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    if (logDate.toDateString() === yesterday.toDateString()) return "Yesterday";
    return logDate.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  };

  if (loading) {
    return (
      <div style={styles.container}>
        <div style={styles.loadingPulse}>Loading...</div>
      </div>
    );
  }

  return (
    <div style={styles.container}>
      {(recatId || recatTodoId || reassignProjectId || editingTimeId) && (
        <div
          onClick={() => { setRecatId(null); setRecatTodoId(null); setReassignProjectId(null); setEditingTimeId(null); }}
          style={{ position: "fixed", inset: 0, zIndex: 5 }}
        />
      )}

      {/* Status bar */}
      <div style={styles.statusBar}>
        <span style={{
          ...styles.statusDot,
          background: ollamaStatus.connected ? "#2B8A3E" : "#E8590C",
        }} />
        <span style={styles.statusText}>
          {ollamaStatus.connected ? `Ollama: ${settings.ollamaModel}` : "Ollama: disconnected"}
        </span>
        <span style={styles.statusText}>
          {claudeHasKey ? "Claude: ready" : "Claude: no env key"}
        </span>
        {reclassifyProgress && (
          <span style={{ ...styles.statusText, color: "#E67700" }}>{reclassifyProgress}</span>
        )}
      </div>

      <header style={styles.header}>
        <div style={styles.headerLeft}>
          <h1 style={styles.title}>Activity Log</h1>
          <span style={styles.subtitle}>
            {logDateEntries.length} entries {isToday ? "today" : formatLogDate()}{logDateTotalMin > 0 ? ` · ${formatDuration(logDateTotalMin)} tracked` : ""} · {entries.length} total
          </span>
        </div>
        <div style={styles.headerRight}>
          {view === "log" ? (
            <>
              <button onClick={() => setView("todos")} style={{
                ...styles.tabBtn,
                ...(openTodoCount > 0 ? { color: "#E67700", borderColor: "#E6770044" } : {}),
              }}>
                Todos{openTodoCount > 0 ? ` (${openTodoCount})` : ""}
              </button>
              <button onClick={() => setView("analysis")} style={{
                ...styles.tabBtn,
                ...(analysis ? { color: "#E8590C", borderColor: "#E8590C44" } : {}),
              }}>
                Analysis{analysis ? " ●" : ""}
              </button>
              <button onClick={() => setView("history")} style={styles.tabBtn}>History</button>
              <button onClick={() => setView("projects")} style={styles.tabBtn}>
                Projects{projects.filter((p) => p.status === "active").length > 0 ? ` (${projects.filter((p) => p.status === "active").length})` : ""}
              </button>
              <button onClick={() => setView("settings")} style={styles.tabBtn}>⚙</button>
            </>
          ) : (
            <button onClick={() => setView("log")} style={styles.tabBtn}>← Log</button>
          )}
        </div>
      </header>

      {/* ── LOG VIEW ──────────────────────────────────────────────────────── */}

      {view === "log" && (
        <>
          {/* Date navigation */}
          <div style={styles.dateNav}>
            <button onClick={() => shiftLogDate(-1)} style={styles.dateNavBtn}>←</button>
            <span
              style={{ ...styles.dateNavLabel, cursor: isToday ? "default" : "pointer" }}
              onClick={() => !isToday && setLogDate(new Date())}
              title={isToday ? "" : "Jump to today"}
            >
              {formatLogDate()}
            </span>
            <button onClick={() => shiftLogDate(1)} disabled={isToday} style={{ ...styles.dateNavBtn, opacity: isToday ? 0.2 : 1 }}>→</button>
          </div>

          {/* Working status toggle - only on today */}
          {isToday && (
          <button
            onClick={toggleWorking}
            style={{
              ...styles.workingToggle,
              background: isWorking ? "#2B8A3E18" : "#1a1a1a",
              borderColor: isWorking ? "#2B8A3E66" : "#282828",
            }}
          >
            <span style={{
              ...styles.workingDot,
              background: isWorking ? "#2B8A3E" : "#555",
              boxShadow: isWorking ? "0 0 8px #2B8A3E88" : "none",
            }} />
            <span style={{ ...styles.workingLabel, color: isWorking ? "#2B8A3E" : "#666" }}>
              {isWorking ? "Working" : "Not Working"}
            </span>
            <span style={styles.workingHint}>
              {isWorking ? "click to clock out" : "click to clock in"}
            </span>
          </button>
          )}

          {/* Quick Entry - only on today */}
          {isToday && (
          <div style={styles.entryBox}>
            <div style={styles.catRow}>
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCat(cat.id)}
                  style={{
                    ...styles.catPill,
                    background: selectedCat === cat.id ? cat.color : "transparent",
                    color: selectedCat === cat.id ? "#fff" : "#999",
                    borderColor: selectedCat === cat.id ? cat.color : "#333",
                  }}
                >
                  {cat.icon} {cat.label}
                </button>
              ))}
            </div>
            <div style={styles.inputRow}>
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addEntry()}
                placeholder='What did you just finish? (add "TODO" to create a task)'
                style={styles.input}
                autoFocus
              />
              <button onClick={addEntry} disabled={!input.trim()} style={{ ...styles.addBtn, opacity: input.trim() ? 1 : 0.3 }}>
                Log
              </button>
            </div>
          </div>
          )}

          {/* 24-hour timeline bar */}
          <div style={styles.timelineContainer}>
            <div style={styles.timelineBar}>
              {(() => {
                const segments = [];
                // Handle entries with explicit start/end times
                const newEntries = logDateEntries.filter((e) => e.startTime && e.endTime);
                newEntries.forEach((entry) => {
                  const start = new Date(entry.startTime);
                  const end = new Date(entry.endTime);
                  const startMins = start.getHours() * 60 + start.getMinutes();
                  const endMins = end.getHours() * 60 + end.getMinutes();
                  const leftPct = (startMins / 1440) * 100;
                  const widthPct = ((endMins - startMins) / 1440) * 100;
                  if (widthPct > 0) {
                    segments.push({
                      id: entry.id,
                      left: leftPct,
                      width: widthPct,
                      color: getProjectColor(entry.projectId),
                      projectName: getProjectName(entry.projectId),
                      text: entry.text,
                      startTime: formatTime(entry.startTime),
                      endTime: formatTime(entry.endTime),
                      duration: formatDuration((endMins - startMins)),
                    });
                  }
                });
                // Fallback: handle old entries without start/end times
                const oldEntries = logDateEntries.filter((e) => !e.startTime || !e.endTime);
                if (oldEntries.length > 1) {
                  const sorted = [...oldEntries].sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
                  sorted.forEach((entry, i) => {
                    if (i === sorted.length - 1) return;
                    const start = new Date(entry.timestamp);
                    const end = new Date(sorted[i + 1].timestamp);
                    const startMins = start.getHours() * 60 + start.getMinutes();
                    const endMins = end.getHours() * 60 + end.getMinutes();
                    const leftPct = (startMins / 1440) * 100;
                    const widthPct = ((endMins - startMins) / 1440) * 100;
                    if (widthPct > 0) {
                      segments.push({
                        id: entry.id,
                        left: leftPct,
                        width: widthPct,
                        color: getProjectColor(entry.projectId),
                        projectName: getProjectName(entry.projectId),
                        text: entry.text,
                        startTime: formatTime(entry.timestamp),
                        endTime: formatTime(sorted[i + 1].timestamp),
                        duration: formatDuration((endMins - startMins)),
                      });
                    }
                  });
                }
                return segments.map((seg) => (
                  <div
                    key={seg.id}
                    style={{
                      position: "absolute",
                      left: `${seg.left}%`,
                      width: `${seg.width}%`,
                      height: "100%",
                      background: seg.color,
                      borderRadius: 2,
                      cursor: "pointer",
                    }}
                    title={`${seg.projectName}: ${seg.text}\n${seg.startTime} - ${seg.endTime} (${seg.duration})`}
                  />
                ));
              })()}
            </div>
            <div style={styles.timelineLabels}>
              <span>12am</span>
              <span>6am</span>
              <span>12pm</span>
              <span>6pm</span>
              <span>12am</span>
            </div>
          </div>
          {logDateTotalMin > 0 && (
            <div style={styles.catTotalsRow}>
              <span style={styles.catTotalAll}>Total tracked: {formatDuration(logDateTotalMin)}</span>
            </div>
          )}

          <div style={styles.logSplitContainer}>
            <div style={styles.logLeftPane}>
              <div style={styles.entriesList}>
                {logDateEnriched.length === 0 ? (
                  <div style={styles.emptyState}>
                    <div style={styles.emptyIcon}>◎</div>
                    <div style={styles.emptyText}>{isToday ? "No entries yet today. Start logging!" : "No entries on this day."}</div>
                  </div>
                ) : (
                  logDateEnriched.map((entry) => {
                    const cat = CAT_MAP[entry.category];
                    return (
                      <div key={entry.id} style={styles.entryItem}>
                        <div style={{ position: "relative" }}>
                          <div onClick={() => setRecatId(recatId === entry.id ? null : entry.id)} style={{ ...styles.entryDot, background: cat?.color || "#666", cursor: "pointer" }} title="Click to recategorize" />
                          {recatId === entry.id && (
                            <div style={styles.recatPopup}>
                              {CATEGORIES.map((c) => (
                                <button key={c.id} onClick={() => recategorize(entry.id, c.id)} style={{ ...styles.recatOption, background: entry.category === c.id ? c.color : "transparent", color: entry.category === c.id ? "#fff" : "#aaa" }} title={c.label}>{c.icon}</button>
                              ))}
                            </div>
                          )}
                        </div>
                        <div style={styles.entryContent}>
                          {renderTimeEditor(entry)}
                          {editingId === entry.id ? (
                            <input value={editText} onChange={(e) => setEditText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") saveEdit(entry.id); if (e.key === "Escape") setEditingId(null); }} onBlur={() => saveEdit(entry.id)} style={styles.editInput} autoFocus />
                          ) : (
                            <span style={styles.entryText} onDoubleClick={() => startEdit(entry)}>{entry.text}</span>
                          )}
                        </div>
                        {renderProjectTag(entry.id, entry.projectId)}
                        <button onClick={() => deleteEntry(entry.id)} style={styles.deleteBtn} title="Delete">×</button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
            <div style={styles.logRightPane}>
              <div style={styles.pieChartSection}>
                <div style={{ fontSize: 11, color: "#666", marginBottom: 12, textAlign: "center" }}>Time by Project</div>
                {(() => {
                  const projectTotals = getProjectTotals(logDateEntries);
                  const pieData = Object.entries(projectTotals)
                    .filter(([, mins]) => mins > 0)
                    .map(([pid, mins]) => ({
                      value: mins,
                      color: getProjectColor(pid),
                      label: getProjectName(pid),
                    }))
                    .sort((a, b) => b.value - a.value);

                  if (pieData.length === 0) {
                    return <div style={{ fontSize: 11, color: "#444", textAlign: "center" }}>{logDateEntries.length < 2 ? "Log 2+ entries to see time" : `No time data (${logDateEntries.length} entries)`}</div>;
                  }

                  return (
                    <>
                      <div style={{ display: "flex", justifyContent: "center", marginBottom: 12 }}>
                        <PieChart data={pieData} size={468} />
                      </div>
                      <div style={styles.pieLegend}>
                        {pieData.map((d, i) => (
                          <div key={i} style={styles.pieLegendItem}>
                            <span style={{ ...styles.pieLegendDot, background: d.color }} />
                            <span style={styles.pieLegendLabel}>{d.label}</span>
                            <span style={styles.pieLegendValue}>{formatDuration(d.value)}</span>
                          </div>
                        ))}
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>
          </div>

          <div style={styles.actionBar}>
            <button onClick={runAnalysis} style={{ ...styles.analyzeBtn, opacity: entries.length === 0 || analyzing ? 0.4 : 1 }} disabled={entries.length === 0 || analyzing}>
              {analyzing ? "Analyzing..." : "⚡ Analyze My Time (Claude)"}
            </button>
          </div>
        </>
      )}

      {/* ── HISTORY VIEW ──────────────────────────────────────────────────── */}

      {view === "history" && (
        <div style={styles.historyView}>
          {entries.length === 0 ? (
            <div style={styles.emptyState}><div style={styles.emptyText}>No history yet.</div></div>
          ) : (
            <>
              {groupByDate(entries).map(([dateStr, items]) => {
                const enriched = withDurations(items);
                const totals = getCategoryTotals(items);
                const totalMin = Object.values(totals).reduce((s, v) => s + v, 0);
                return (
                  <div key={dateStr} style={styles.dateGroup}>
                    <div style={styles.dateHeader}>
                      <span>{formatDate(items[0].timestamp)}</span>
                      <span style={styles.dateCount}>{items.length} entries{totalMin > 0 ? ` · ${formatDuration(totalMin)} tracked` : ""}</span>
                    </div>
                    {enriched.map((entry) => {
                      const cat = CAT_MAP[entry.category];
                      return (
                        <div key={entry.id} style={styles.entryItem}>
                          <div style={{ position: "relative" }}>
                            <div onClick={() => setRecatId(recatId === entry.id ? null : entry.id)} style={{ ...styles.entryDot, background: cat?.color || "#666", cursor: "pointer" }} title="Click to recategorize" />
                            {recatId === entry.id && (
                              <div style={styles.recatPopup}>
                                {CATEGORIES.map((c) => (
                                  <button key={c.id} onClick={() => recategorize(entry.id, c.id)} style={{ ...styles.recatOption, background: entry.category === c.id ? c.color : "transparent", color: entry.category === c.id ? "#fff" : "#aaa" }} title={c.label}>{c.icon}</button>
                                ))}
                              </div>
                            )}
                          </div>
                          <div style={styles.entryContent}>
                            {renderTimeEditor(entry)}
                            <span style={styles.entryText}>{entry.text}</span>
                          </div>
                          {renderProjectTag(entry.id, entry.projectId)}
                          <span style={{ ...styles.entryCatTag, color: cat?.color }}>{cat?.label}</span>
                          <button onClick={() => deleteEntry(entry.id)} style={styles.deleteBtn}>×</button>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
              <div style={styles.clearRow}>
                <button onClick={() => { if (window.confirm("Clear all entries? This cannot be undone.")) clearAll(); }} style={styles.clearBtn}>Clear All Entries</button>
              </div>
            </>
          )}
        </div>
      )}

      {/* ── TODOS VIEW ────────────────────────────────────────────────────── */}

      {view === "todos" && (
        <div style={styles.todosView}>
          <div style={styles.todoFilterRow}>
            {CATEGORIES.map((cat) => {
              const active = todoFilters.has(cat.id);
              const count = todos.filter((t) => t.category === cat.id && !t.done).length;
              return (
                <button key={cat.id} onClick={() => toggleTodoFilter(cat.id)} style={{
                  ...styles.catPill,
                  background: active ? cat.color : "transparent",
                  color: active ? "#fff" : "#666",
                  borderColor: active ? cat.color : "#333",
                  opacity: count === 0 && !active ? 0.4 : 1,
                }}>
                  {cat.icon} {cat.label}{count > 0 ? ` (${count})` : ""}
                </button>
              );
            })}
          </div>

          {filteredTodos.length === 0 ? (
            <div style={styles.emptyState}>
              <div style={styles.emptyIcon}>✓</div>
              <div style={styles.emptyText}>
                {todos.length === 0 ? 'No todos yet. Tag an entry with "TODO" to add one.' : "No todos match these filters."}
              </div>
            </div>
          ) : (
            <>
              {filteredTodos.filter((t) => !t.done).length > 0 && (
                <div style={styles.todoSection}>
                  {filteredTodos.filter((t) => !t.done).map((todo) => {
                    const cat = CAT_MAP[todo.category];
                    return (
                      <div key={todo.id} style={{ ...styles.todoItem, position: "relative" }} onMouseEnter={() => setHoveredTodoId(todo.id)} onMouseLeave={() => setHoveredTodoId(null)}>
                        <button onClick={() => toggleTodo(todo.id)} style={styles.todoCheckbox}><span style={styles.todoCheckboxInner} /></button>
                        <div style={styles.todoContent}>
                          <span style={styles.todoText}>{todo.text}</span>
                          <span onClick={(e) => { e.stopPropagation(); setRecatTodoId(recatTodoId === todo.id ? null : todo.id); }} style={{ ...styles.todoCat, color: cat?.color, cursor: "pointer", position: "relative" }}>
                            {cat?.icon} {cat?.label}
                            {recatTodoId === todo.id && (
                              <div style={styles.recatPopup}>
                                {CATEGORIES.map((c) => (
                                  <button key={c.id} onClick={(e) => { e.stopPropagation(); recategorizeTodo(todo.id, c.id); }} style={{ ...styles.recatOption, background: c.id === todo.category ? c.color + "22" : "transparent", color: c.color }} title={c.label}>{c.icon}</button>
                                ))}
                              </div>
                            )}
                          </span>
                          {renderProjectTag(todo.id, todo.projectId)}
                        </div>
                        <button onClick={() => deleteTodo(todo.id)} style={styles.deleteBtn}>×</button>
                        {editingTodoDescId === todo.id ? (
                          <div style={styles.todoDescEdit} onClick={(e) => e.stopPropagation()}>
                            <textarea value={editTodoDesc} onChange={(e) => setEditTodoDesc(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); saveTodoDesc(todo.id); } if (e.key === "Escape") setEditingTodoDescId(null); }} autoFocus rows={2} placeholder="Add a description..." style={styles.todoDescTextarea} />
                            <div style={styles.todoDescActions}>
                              <button onClick={() => saveTodoDesc(todo.id)} style={styles.todoDescSave}>Save</button>
                              <button onClick={() => setEditingTodoDescId(null)} style={styles.todoDescCancel}>Cancel</button>
                            </div>
                          </div>
                        ) : (
                          <div onClick={() => startEditTodoDesc(todo)} style={styles.todoDescClickable}>
                            {todo.description ? todo.description : <span style={{ color: "#444" }}>+ add description</span>}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {filteredTodos.filter((t) => t.done).length > 0 && (
                <div style={styles.todoSection}>
                  <div style={styles.todoDoneHeader}>Completed ({filteredTodos.filter((t) => t.done).length})</div>
                  {filteredTodos.filter((t) => t.done).map((todo) => {
                    const cat = CAT_MAP[todo.category];
                    return (
                      <div key={todo.id} style={{ ...styles.todoItem, opacity: 0.5, position: "relative" }} onMouseEnter={() => setHoveredTodoId(todo.id)} onMouseLeave={() => setHoveredTodoId(null)}>
                        <button onClick={() => toggleTodo(todo.id)} style={styles.todoCheckbox}><span style={styles.todoCheckboxChecked}>✓</span></button>
                        <div style={styles.todoContent}>
                          <span style={{ ...styles.todoText, textDecoration: "line-through", color: "#555" }}>{todo.text}</span>
                          <span onClick={(e) => { e.stopPropagation(); setRecatTodoId(recatTodoId === todo.id ? null : todo.id); }} style={{ ...styles.todoCat, color: cat?.color, cursor: "pointer", position: "relative" }}>
                            {cat?.icon} {cat?.label}
                            {recatTodoId === todo.id && (
                              <div style={styles.recatPopup}>
                                {CATEGORIES.map((c) => (
                                  <button key={c.id} onClick={(e) => { e.stopPropagation(); recategorizeTodo(todo.id, c.id); }} style={{ ...styles.recatOption, background: c.id === todo.category ? c.color + "22" : "transparent", color: c.color }} title={c.label}>{c.icon}</button>
                                ))}
                              </div>
                            )}
                          </span>
                          {renderProjectTag(todo.id, todo.projectId)}
                        </div>
                        <button onClick={() => deleteTodo(todo.id)} style={styles.deleteBtn}>×</button>
                        {editingTodoDescId === todo.id ? (
                          <div style={styles.todoDescEdit} onClick={(e) => e.stopPropagation()}>
                            <textarea value={editTodoDesc} onChange={(e) => setEditTodoDesc(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); saveTodoDesc(todo.id); } if (e.key === "Escape") setEditingTodoDescId(null); }} autoFocus rows={2} placeholder="Add a description..." style={styles.todoDescTextarea} />
                            <div style={styles.todoDescActions}>
                              <button onClick={() => saveTodoDesc(todo.id)} style={styles.todoDescSave}>Save</button>
                              <button onClick={() => setEditingTodoDescId(null)} style={styles.todoDescCancel}>Cancel</button>
                            </div>
                          </div>
                        ) : (
                          <div onClick={() => startEditTodoDesc(todo)} style={styles.todoDescClickable}>
                            {todo.description ? todo.description : <span style={{ color: "#444" }}>+ add description</span>}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ── PROJECTS VIEW ─────────────────────────────────────────────────── */}

      {view === "projects" && (
        <div style={styles.historyView}>
          <div style={styles.entryBox}>
            <div style={{ fontSize: 13, color: "#888", marginBottom: 10 }}>New Project</div>
            <input type="text" value={newProjectName} onChange={(e) => setNewProjectName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && newProjectName.trim() && addProject()} placeholder="Project name..." style={{ ...styles.input, marginBottom: 8 }} autoFocus />
            <textarea value={newProjectDesc} onChange={(e) => setNewProjectDesc(e.target.value)} placeholder="Description (what kind of tasks belong here?)..." rows={2} style={styles.todoDescTextarea} />
            <button onClick={addProject} disabled={!newProjectName.trim()} style={{ ...styles.addBtn, marginTop: 8, opacity: newProjectName.trim() ? 1 : 0.3 }}>Add Project</button>
          </div>

          {/* Batch reclassify */}
          {projects.filter((p) => p.status === "active").length > 0 && (
            <div style={{ padding: "8px 0", marginBottom: 12 }}>
              <button
                onClick={() => batchReclassify(null)}
                disabled={reclassifying || !ollamaStatus.connected}
                style={{ ...styles.tabBtn, opacity: reclassifying || !ollamaStatus.connected ? 0.4 : 1 }}
              >
                {reclassifying ? "Classifying..." : "🔄 Reclassify All Items"}
              </button>
              {!ollamaStatus.connected && (
                <span style={{ fontSize: 10, color: "#E8590C", marginLeft: 8 }}>Ollama not connected</span>
              )}
            </div>
          )}

          {projects.filter((p) => p.status === "active").length > 0 && (
            <div style={styles.todoSection}>
              <div style={{ ...styles.todoDoneHeader, color: "#2B8A3E" }}>Active ({projects.filter((p) => p.status === "active").length})</div>
              {projects.filter((p) => p.status === "active").map((proj) => (
                <div key={proj.id} style={styles.projectItem}>
                  <div style={styles.projectHeader}>
                    <span style={{ position: "relative" }}>
                      <span
                        style={{ ...styles.projectDot, background: proj.color || "#8B5CF6", cursor: "pointer" }}
                        onClick={() => setColorPickerProjectId(colorPickerProjectId === proj.id ? null : proj.id)}
                        title="Click to change color"
                      />
                      {colorPickerProjectId === proj.id && (
                        <div style={styles.colorPicker}>
                          {PROJECT_COLORS.map((c) => (
                            <span
                              key={c}
                              onClick={() => { updateProject(proj.id, { color: c }); setColorPickerProjectId(null); }}
                              style={{ ...styles.colorOption, background: c, outline: proj.color === c ? "2px solid #fff" : "none" }}
                            />
                          ))}
                        </div>
                      )}
                    </span>
                    {editingProjectId === proj.id ? (
                      <input value={proj.name} onChange={(e) => updateProject(proj.id, { name: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter" || e.key === "Escape") setEditingProjectId(null); }} onBlur={() => setEditingProjectId(null)} style={styles.editInput} autoFocus />
                    ) : (
                      <span style={styles.projectName} onDoubleClick={() => setEditingProjectId(proj.id)}>{proj.name}</span>
                    )}
                    <div style={{ display: "flex", gap: 6, marginLeft: "auto" }}>
                      <button onClick={() => updateProject(proj.id, { status: "inactive" })} style={{ ...styles.tabBtn, fontSize: 10 }}>Deactivate</button>
                      <button onClick={() => deleteProject(proj.id)} style={styles.deleteBtn}>×</button>
                    </div>
                  </div>
                  {editingProjectDescId === proj.id ? (
                    <div style={{ marginLeft: 18, marginTop: 6 }}>
                      <textarea value={editProjectDesc} onChange={(e) => setEditProjectDesc(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); updateProject(proj.id, { description: editProjectDesc }); setEditingProjectDescId(null); } if (e.key === "Escape") setEditingProjectDescId(null); }} autoFocus rows={2} placeholder="Describe what tasks belong to this project..." style={styles.todoDescTextarea} />
                      <div style={styles.todoDescActions}>
                        <button onClick={() => { updateProject(proj.id, { description: editProjectDesc }); setEditingProjectDescId(null); }} style={styles.todoDescSave}>Save</button>
                        <button onClick={() => setEditingProjectDescId(null)} style={styles.todoDescCancel}>Cancel</button>
                      </div>
                    </div>
                  ) : (
                    <div style={styles.projectDesc} onClick={() => { setEditingProjectDescId(proj.id); setEditProjectDesc(proj.description || ""); }}>
                      {proj.description || <span style={{ color: "#444" }}>+ add description (helps with auto-classification)</span>}
                    </div>
                  )}
                  <div style={styles.projectStats}>
                    {entries.filter((e) => e.projectId === proj.id).length} entries · {todos.filter((t) => t.projectId === proj.id && !t.done).length} open todos
                  </div>
                </div>
              ))}
            </div>
          )}

          {projects.filter((p) => p.status === "inactive").length > 0 && (
            <div style={styles.todoSection}>
              <div style={styles.todoDoneHeader}>Inactive ({projects.filter((p) => p.status === "inactive").length})</div>
              {projects.filter((p) => p.status === "inactive").map((proj) => (
                <div key={proj.id} style={{ ...styles.projectItem, opacity: 0.6 }}>
                  <div style={styles.projectHeader}>
                    <span style={{ position: "relative" }}>
                      <span
                        style={{ ...styles.projectDot, background: proj.color || "#444", opacity: 0.5, cursor: "pointer" }}
                        onClick={() => setColorPickerProjectId(colorPickerProjectId === proj.id ? null : proj.id)}
                        title="Click to change color"
                      />
                      {colorPickerProjectId === proj.id && (
                        <div style={styles.colorPicker}>
                          {PROJECT_COLORS.map((c) => (
                            <span
                              key={c}
                              onClick={() => { updateProject(proj.id, { color: c }); setColorPickerProjectId(null); }}
                              style={{ ...styles.colorOption, background: c, outline: proj.color === c ? "2px solid #fff" : "none" }}
                            />
                          ))}
                        </div>
                      )}
                    </span>
                    <span style={styles.projectName}>{proj.name}</span>
                    <div style={{ display: "flex", gap: 6, marginLeft: "auto" }}>
                      <button onClick={() => updateProject(proj.id, { status: "active" })} style={{ ...styles.tabBtn, fontSize: 10 }}>Activate</button>
                      <button onClick={() => deleteProject(proj.id)} style={styles.deleteBtn}>×</button>
                    </div>
                  </div>
                  {editingProjectDescId === proj.id ? (
                    <div style={{ marginLeft: 18, marginTop: 6 }}>
                      <textarea value={editProjectDesc} onChange={(e) => setEditProjectDesc(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); updateProject(proj.id, { description: editProjectDesc }); setEditingProjectDescId(null); } if (e.key === "Escape") setEditingProjectDescId(null); }} autoFocus rows={2} style={styles.todoDescTextarea} />
                      <div style={styles.todoDescActions}>
                        <button onClick={() => { updateProject(proj.id, { description: editProjectDesc }); setEditingProjectDescId(null); }} style={styles.todoDescSave}>Save</button>
                        <button onClick={() => setEditingProjectDescId(null)} style={styles.todoDescCancel}>Cancel</button>
                      </div>
                    </div>
                  ) : (
                    <div style={styles.projectDesc} onClick={() => { setEditingProjectDescId(proj.id); setEditProjectDesc(proj.description || ""); }}>
                      {proj.description || <span style={{ color: "#444" }}>+ add description</span>}
                    </div>
                  )}
                  <div style={styles.projectStats}>
                    {entries.filter((e) => e.projectId === proj.id).length} entries · {todos.filter((t) => t.projectId === proj.id && !t.done).length} open todos
                  </div>
                </div>
              ))}
            </div>
          )}

          {projects.length === 0 && (
            <div style={styles.emptyState}>
              <div style={styles.emptyIcon}>📁</div>
              <div style={styles.emptyText}>No projects yet. Add a project above to start auto-classifying your log entries and todos.</div>
            </div>
          )}

          <div style={{ ...styles.projectStats, padding: "12px 0", borderTop: "1px solid #252525", marginTop: 12 }}>
            <span style={{ color: "#555" }}>📂 Miscellaneous:</span>{" "}
            {entries.filter((e) => !e.projectId || e.projectId === "misc").length} entries · {todos.filter((t) => (!t.projectId || t.projectId === "misc") && !t.done).length} open todos
          </div>
        </div>
      )}

      {/* ── ANALYSIS VIEW ─────────────────────────────────────────────────── */}

      {view === "analysis" && (
        <div style={styles.analysisView}>
          {analyzing ? (
            <div style={styles.analyzingState}>
              <div style={styles.spinner} />
              <div style={styles.analyzingText}>Analyzing {entries.length} entries via Claude...</div>
            </div>
          ) : analysisError ? (
            <div style={styles.emptyState}>
              <div style={{ ...styles.emptyText, color: "#E8590C" }}>{analysisError}</div>
              <button onClick={runAnalysis} style={{ ...styles.tabBtn, marginTop: 12 }}>Retry</button>
            </div>
          ) : analysis ? (
            <>
              <div style={styles.analysisHeader}>
                <span style={styles.analysisTimestamp}>
                  Last run: {new Date(analysis.timestamp).toLocaleString()} · {analysis.entryCount} entries analyzed
                </span>
                <button onClick={runAnalysis} style={{ ...styles.tabBtn, color: "#E8590C", borderColor: "#E8590C44" }}>Re-analyze</button>
              </div>
              <div style={styles.analysisBody}>
                {analysis.text.split("\n").map((line, i) => {
                  if (!line.trim()) return <div key={i} style={{ height: 12 }} />;
                  if (line.startsWith("##")) return <h3 key={i} style={styles.analysisH}>{line.replace(/^#+\s*/, "")}</h3>;
                  if (line.startsWith("**") && line.endsWith("**")) return <h4 key={i} style={styles.analysisSub}>{line.replace(/\*\*/g, "")}</h4>;
                  return <p key={i} style={styles.analysisP}>{line}</p>;
                })}
              </div>
            </>
          ) : (
            <div style={styles.emptyState}>
              <div style={styles.emptyIcon}>⚡</div>
              <div style={styles.emptyText}>No analysis yet.</div>
              <button onClick={runAnalysis} disabled={entries.length === 0 || !claudeHasKey} style={{ ...styles.analyzeBtn, marginTop: 16, opacity: entries.length === 0 || !claudeHasKey ? 0.3 : 1 }}>
                {claudeHasKey ? "Analyze My Time" : "Set ANTHROPIC_API_KEY env var"}
              </button>
            </div>
          )}
        </div>
      )}

      {/* ── SETTINGS VIEW ─────────────────────────────────────────────────── */}

      {view === "settings" && (
        <div style={styles.historyView}>
          <div style={styles.entryBox}>
            <div style={{ fontSize: 15, fontWeight: 600, color: "#e0e0e0", marginBottom: 16 }}>Settings</div>

            <div style={{ marginBottom: 20 }}>
              <div style={{ fontSize: 12, color: "#888", marginBottom: 6 }}>Ollama (local AI — classification & todo refinement)</div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                <span style={{ ...styles.statusDot, background: ollamaStatus.connected ? "#2B8A3E" : "#E8590C" }} />
                <span style={{ fontSize: 12, color: ollamaStatus.connected ? "#2B8A3E" : "#E8590C" }}>
                  {ollamaStatus.connected ? "Connected" : "Not connected — install Ollama from ollama.com"}
                </span>
              </div>
              <label style={{ fontSize: 12, color: "#666", display: "block", marginBottom: 4 }}>Model</label>
              {ollamaStatus.connected && ollamaStatus.models.length > 0 ? (
                <select
                  value={settingsOllamaModel}
                  onChange={(e) => setSettingsOllamaModel(e.target.value)}
                  style={{ ...styles.input, marginBottom: 4, fontSize: 12, cursor: "pointer" }}
                >
                  {ollamaStatus.models.map((model) => (
                    <option key={model} value={model}>{model}</option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={settingsOllamaModel}
                  onChange={(e) => setSettingsOllamaModel(e.target.value)}
                  placeholder="llama3.1:8b"
                  style={{ ...styles.input, marginBottom: 4, fontSize: 12 }}
                />
              )}
              <div style={{ fontSize: 10, color: "#444" }}>
                {ollamaStatus.connected
                  ? `${ollamaStatus.models.length} model${ollamaStatus.models.length !== 1 ? "s" : ""} available`
                  : <>Run <code style={{ background: "#1a1a1a", padding: "1px 4px", borderRadius: 3 }}>ollama pull {settingsOllamaModel || "llama3.1:8b"}</code> to download</>
                }
              </div>
            </div>

            <div style={{ marginBottom: 20 }}>
              <div style={{ fontSize: 12, color: "#888", marginBottom: 6 }}>Claude API (cloud AI — time analysis)</div>
              <div style={{ fontSize: 11, color: claudeHasKey ? "#2B8A3E" : "#666", marginBottom: 4 }}>
                {claudeHasKey ? "✓ ANTHROPIC_API_KEY detected" : "✗ ANTHROPIC_API_KEY not set"}
              </div>
              <div style={{ fontSize: 10, color: "#444" }}>
                Set the <code style={{ background: "#1a1a1a", padding: "1px 4px", borderRadius: 3 }}>ANTHROPIC_API_KEY</code> environment variable to enable the "Analyze My Time" feature
              </div>
            </div>

            <button onClick={handleSaveSettings} style={styles.addBtn}>
              Save Settings
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────────

const styles = {
  container: {
    fontFamily: "'IBM Plex Mono', 'SF Mono', 'Fira Code', 'Cascadia Code', monospace",
    background: "#111",
    color: "#e0e0e0",
    minHeight: "100vh",
    margin: "0 auto",
    padding: "0 16px 20px",
    boxSizing: "border-box",
  },
  statusBar: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    padding: "6px 0",
    marginBottom: 4,
    borderBottom: "1px solid #1e1e1e",
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: "50%",
    flexShrink: 0,
    display: "inline-block",
  },
  statusText: {
    fontSize: 10,
    color: "#555",
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-end",
    marginBottom: 20,
    paddingBottom: 12,
    borderBottom: "1px solid #282828",
  },
  headerLeft: {},
  headerRight: { display: "flex", gap: 8, flexWrap: "wrap" },
  title: { fontSize: 20, fontWeight: 600, margin: 0, color: "#fff", letterSpacing: "-0.5px" },
  subtitle: { fontSize: 11, color: "#666", marginTop: 2, display: "block" },
  tabBtn: {
    background: "transparent",
    border: "1px solid #333",
    color: "#888",
    padding: "5px 12px",
    borderRadius: 4,
    fontSize: 11,
    cursor: "pointer",
    fontFamily: "inherit",
  },
  workingToggle: {
    display: "flex", alignItems: "center", gap: 10, width: "100%",
    padding: "10px 14px", marginBottom: 12, borderRadius: 8,
    border: "1px solid", cursor: "pointer", fontFamily: "inherit",
    transition: "all 0.2s", boxSizing: "border-box",
  },
  workingDot: { width: 10, height: 10, borderRadius: "50%", flexShrink: 0, transition: "all 0.3s" },
  workingLabel: { fontSize: 13, fontWeight: 600, transition: "color 0.2s" },
  workingHint: { fontSize: 10, color: "#444", marginLeft: "auto" },
  entryBox: {
    background: "#1a1a1a", borderRadius: 8, padding: 14, marginBottom: 16, border: "1px solid #252525",
  },
  catRow: { display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 12 },
  catPill: {
    border: "1px solid", borderRadius: 20, padding: "3px 10px", fontSize: 11,
    cursor: "pointer", fontFamily: "inherit", transition: "all 0.15s", whiteSpace: "nowrap",
  },
  inputRow: { display: "flex", gap: 8 },
  input: {
    flex: 1, background: "#111", border: "1px solid #333", borderRadius: 6,
    padding: "10px 12px", color: "#fff", fontSize: 14, fontFamily: "inherit", outline: "none",
  },
  addBtn: {
    background: "#E8590C", border: "none", borderRadius: 6, padding: "10px 20px",
    color: "#fff", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", transition: "opacity 0.15s",
  },
  timelineContainer: { marginBottom: 12 },
  timelineBar: { position: "relative", height: 20, background: "#1a1a1a", borderRadius: 4, overflow: "hidden", border: "1px solid #282828" },
  timelineLabels: { display: "flex", justifyContent: "space-between", fontSize: 9, color: "#444", marginTop: 4, paddingInline: 2 },
  catTotalsRow: { display: "flex", flexWrap: "wrap", gap: "4px 12px", marginBottom: 16, alignItems: "center" },
  catTotalLabel: { fontSize: 10, opacity: 0.8 },
  catTotalAll: { fontSize: 10, color: "#555", marginLeft: "auto" },
  durationTag: {
    fontSize: 10, color: "#888", background: "#1e1e1e", padding: "2px 6px",
    borderRadius: 3, flexShrink: 0, fontVariantNumeric: "tabular-nums",
  },
  entriesList: { minHeight: 120, flex: 1 },
  logSplitContainer: { display: "flex", gap: 16, minHeight: 200 },
  logLeftPane: { flex: 1, minWidth: 0, display: "flex", flexDirection: "column" },
  logRightPane: { width: 500, flexShrink: 0 },
  pieChartSection: { position: "sticky", top: 10, background: "#141414", borderRadius: 8, padding: 12, border: "1px solid #222" },
  pieLegend: { display: "flex", flexDirection: "column", gap: 6 },
  pieLegendItem: { display: "flex", alignItems: "center", gap: 6, fontSize: 10 },
  pieLegendDot: { width: 8, height: 8, borderRadius: "50%", flexShrink: 0 },
  pieLegendLabel: { flex: 1, color: "#888", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  pieLegendValue: { color: "#666", flexShrink: 0 },
  dateNav: {
    display: "flex", alignItems: "center", justifyContent: "center",
    gap: 12, padding: "8px 0 4px",
  },
  dateNavBtn: {
    background: "transparent", border: "1px solid #333", borderRadius: 6,
    color: "#aaa", cursor: "pointer", padding: "4px 10px", fontSize: 14,
    fontFamily: "inherit", transition: "background 0.1s",
  },
  dateNavLabel: {
    fontSize: 14, color: "#ccc", fontWeight: 600, minWidth: 100, textAlign: "center",
  },
  timeEditPopup: {
    position: "absolute", top: "100%", left: 0, marginTop: 4,
    background: "#1a1a1a", border: "1px solid #333", borderRadius: 8,
    padding: "10px 12px", zIndex: 20, minWidth: 230,
    boxShadow: "0 8px 24px rgba(0,0,0,0.4)",
  },
  timeEditRow: {
    display: "flex", alignItems: "center", gap: 8, marginBottom: 4,
  },
  timeInput: {
    background: "#111", border: "1px solid #333", borderRadius: 4,
    color: "#fff", padding: "4px 6px", fontSize: 12, fontFamily: "inherit",
    width: 170, colorScheme: "dark",
  },
  entryItem: {
    display: "flex", alignItems: "center", gap: 10, padding: "9px 4px",
    borderBottom: "1px solid #1e1e1e", transition: "background 0.1s",
  },
  entryDot: { width: 10, height: 10, borderRadius: "50%", flexShrink: 0 },
  recatPopup: {
    position: "absolute", top: -4, left: 16, background: "#1a1a1a",
    border: "1px solid #333", borderRadius: 6, padding: 4, display: "flex",
    gap: 2, zIndex: 10, boxShadow: "0 4px 16px rgba(0,0,0,0.5)",
  },
  recatOption: {
    border: "none", borderRadius: 4, width: 26, height: 26, cursor: "pointer",
    fontSize: 12, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "inherit",
    transition: "background 0.1s",
  },
  recatOptionWide: {
    border: "none", borderRadius: 4, padding: "6px 10px", cursor: "pointer",
    fontSize: 11, display: "flex", alignItems: "center", gap: 8, fontFamily: "inherit",
    transition: "background 0.1s", color: "#ccc", textAlign: "left", width: "100%",
  },
  entryContent: { flex: 1, display: "flex", alignItems: "baseline", gap: 10, minWidth: 0 },
  entryTime: { fontSize: 11, color: "#555", flexShrink: 0, minWidth: 62 },
  entryText: { fontSize: 13, color: "#ccc", overflow: "hidden", textOverflow: "ellipsis" },
  entryCatTag: { fontSize: 10, flexShrink: 0, opacity: 0.7 },
  editInput: {
    flex: 1, background: "#222", border: "1px solid #444", borderRadius: 4,
    padding: "4px 8px", color: "#fff", fontSize: 13, fontFamily: "inherit", outline: "none",
  },
  deleteBtn: {
    background: "transparent", border: "none", color: "#444", fontSize: 18,
    cursor: "pointer", padding: "2px 6px", borderRadius: 4, lineHeight: 1, flexShrink: 0,
  },
  actionBar: { marginTop: 20, display: "flex", gap: 8 },
  analyzeBtn: {
    flex: 1, background: "#E8590C", border: "none", borderRadius: 6, padding: "12px 16px",
    color: "#fff", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", transition: "background 0.2s",
  },
  emptyState: { textAlign: "center", padding: "40px 20px" },
  emptyIcon: { fontSize: 32, color: "#333", marginBottom: 8 },
  emptyText: { fontSize: 13, color: "#555" },
  historyView: { paddingBottom: 40 },
  dateGroup: { marginBottom: 20 },
  dateHeader: {
    display: "flex", justifyContent: "space-between", alignItems: "center",
    fontSize: 13, fontWeight: 600, color: "#888", marginBottom: 8, paddingBottom: 6, borderBottom: "1px solid #222",
  },
  dateCount: { fontSize: 11, color: "#555", fontWeight: 400 },
  clearRow: { textAlign: "center", marginTop: 30 },
  clearBtn: {
    background: "transparent", border: "1px solid #333", color: "#666",
    padding: "8px 20px", borderRadius: 4, fontSize: 11, cursor: "pointer", fontFamily: "inherit",
  },
  loadingPulse: { textAlign: "center", padding: 60, color: "#555", fontSize: 13 },
  analysisView: { paddingBottom: 40 },
  analysisHeader: {
    display: "flex", justifyContent: "space-between", alignItems: "center",
    marginBottom: 16, paddingBottom: 10, borderBottom: "1px solid #222",
  },
  analysisTimestamp: { fontSize: 11, color: "#555" },
  analysisBody: { lineHeight: 1.65 },
  analysisH: { fontSize: 15, fontWeight: 600, color: "#E8590C", margin: "20px 0 8px" },
  analysisSub: { fontSize: 13, fontWeight: 600, color: "#ccc", margin: "16px 0 6px" },
  analysisP: { fontSize: 13, color: "#aaa", margin: "0 0 10px" },
  analyzingState: { textAlign: "center", padding: "60px 20px" },
  spinner: {
    width: 24, height: 24, border: "2px solid #333", borderTop: "2px solid #E8590C",
    borderRadius: "50%", margin: "0 auto 12px", animation: "spin 0.8s linear infinite",
  },
  analyzingText: { fontSize: 13, color: "#666" },
  todosView: { paddingBottom: 40 },
  todoFilterRow: {
    display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 20,
    paddingBottom: 14, borderBottom: "1px solid #222",
  },
  todoSection: { marginBottom: 20 },
  todoDoneHeader: { fontSize: 11, color: "#555", marginBottom: 8, paddingTop: 12, borderTop: "1px solid #222" },
  todoItem: {
    display: "flex", alignItems: "flex-start", flexWrap: "wrap", gap: 10,
    padding: "10px 4px", borderBottom: "1px solid #1a1a1a",
  },
  todoCheckbox: {
    background: "transparent", border: "2px solid #444", borderRadius: 4,
    width: 20, height: 20, cursor: "pointer", flexShrink: 0, display: "flex",
    alignItems: "center", justifyContent: "center", marginTop: 1, padding: 0,
  },
  todoCheckboxInner: { display: "block", width: 8, height: 8, borderRadius: 1 },
  todoCheckboxChecked: { color: "#2B8A3E", fontSize: 12, fontWeight: 700, lineHeight: 1 },
  todoContent: { flex: 1, display: "flex", flexDirection: "column", gap: 3, minWidth: 0 },
  todoText: { fontSize: 13, color: "#ccc" },
  todoCat: { fontSize: 10, opacity: 0.7 },
  todoDescClickable: {
    width: "100%", padding: "4px 0 0 30px", fontSize: 11, color: "#777",
    cursor: "pointer", lineHeight: 1.4, boxSizing: "border-box",
  },
  todoDescEdit: { width: "100%", padding: "6px 0 0 30px", boxSizing: "border-box" },
  todoDescTextarea: {
    width: "100%", background: "#1a1a1a", border: "1px solid #383838", borderRadius: 4,
    color: "#ccc", fontFamily: "inherit", fontSize: 12, padding: "6px 8px",
    resize: "vertical", outline: "none", boxSizing: "border-box", lineHeight: 1.4,
  },
  todoDescActions: { display: "flex", gap: 6, marginTop: 4 },
  todoDescSave: {
    background: "#E8590C", color: "#fff", border: "none", borderRadius: 3,
    padding: "3px 10px", fontSize: 11, cursor: "pointer", fontFamily: "inherit",
  },
  todoDescCancel: {
    background: "transparent", color: "#666", border: "1px solid #333", borderRadius: 3,
    padding: "3px 10px", fontSize: 11, cursor: "pointer", fontFamily: "inherit",
  },
  projectTag: {
    fontSize: 10, padding: "1px 6px", borderRadius: 3, background: "#8B5CF611",
    border: "1px solid #8B5CF622", whiteSpace: "nowrap", flexShrink: 0,
  },
  projectItem: { padding: "12px 8px", borderBottom: "1px solid #1a1a1a" },
  projectHeader: { display: "flex", alignItems: "center", gap: 10 },
  projectDot: { display: "inline-block", width: 8, height: 8, borderRadius: "50%", background: "#8B5CF6", flexShrink: 0 },
  colorPicker: {
    position: "absolute", top: "100%", left: -4, marginTop: 6, background: "#1a1a1a",
    border: "1px solid #333", borderRadius: 6, padding: 6, display: "flex", gap: 4,
    flexWrap: "wrap", width: 90, zIndex: 100,
  },
  colorOption: { width: 14, height: 14, borderRadius: "50%", cursor: "pointer", flexShrink: 0 },
  projectName: { fontSize: 14, fontWeight: 500, color: "#e0e0e0", cursor: "default" },
  projectDesc: { fontSize: 12, color: "#777", marginTop: 6, marginLeft: 18, cursor: "pointer", lineHeight: 1.4 },
  projectStats: { fontSize: 11, color: "#555", marginTop: 6, marginLeft: 18 },
};
