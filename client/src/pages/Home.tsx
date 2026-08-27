/* Personal Assistant: a friendly, local-first conversation workspace. Every visible control either changes local state, restores a local task, opens setup, or names an unavailable boundary. */
/* Personal Assistant design: a warm, calm, chat-first workspace; personalization is local, reviewable, and never substitutes for explicit file or account permission. */
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUp, AudioLines, Bolt, Bot, BrainCircuit, CalendarClock, Cable, ChartNoAxesCombined, CheckCircle2, ChevronDown, ChevronRight, CircleAlert, Clock3, ExternalLink, FileText, Film, FolderOpen, Gamepad2, Github, Globe2, KeyRound, ListChecks, LockKeyhole, Menu, Mic, Monitor, Palette, PanelRight, Paperclip, Plus, Presentation, Search, ShieldCheck, Smartphone, Sparkles, StopCircle, Table2, X } from "lucide-react";
import { toast } from "sonner";
import "../live-chat.css";
import "../soft-chat.css";
import "../personal-assistant.css";

type SourceKind = "Document" | "Reference" | "Website";
type Source = { id: string; kind: SourceKind; title: string; subtitle: string; badge: string; content: string[]; href?: string };
type LocalMode = "Chat" | "Agent" | "Website" | "Research" | "Documents" | "Data" | "Media" | "Schedule";
type ModeOption = { id: string; label: string; runnerMode: LocalMode; description: string; availability: "Ready locally" | "Task template" | "Planning only"; prompt?: string; icon: typeof Bot };
type RemoteTask = { id: string; title: string; mode: LocalMode; source: string; status: "Running" | "Completed" | "Failed" | "Cancelled"; output: string; assistant_message?: string; attachment_summary?: string[]; progress_detail?: string; progress_current?: number; progress_total?: number; document_report_path?: string | null; document_report_version?: number; error_message?: string | null; awaiting_input?: boolean; input_prompt?: string | null; started_at: number; ended_at?: number | null };
type Attachment = { id: string; name: string; relative_path: string; content_type: string; requires_confirmation: boolean };
type PdfOperation = "merge" | "split" | "rotate" | "extract_text" | "protect" | "unlock";
type PdfResult = { operation: PdfOperation; output_path: string; download_url: string; pages: number };
type Connection = { id: "files" | "github" | "supabase" | "render"; status: string; detail: string };
type SpeechEngine = { continuous: boolean; interimResults: boolean; lang: string; onresult: ((event: unknown) => void) | null; onerror: (() => void) | null; onend: (() => void) | null; start: () => void; stop: () => void };

const BRIDGE_URL = "http://127.0.0.1:8765";
const AVATAR_URL = "/personal-assistant-avatar.png";
const SESSION_STORAGE_KEY = "personal-assistant-active-task-ids";
const HISTORY_STORAGE_KEY = "personal-assistant-task-history";
const MEMORY_STORAGE_KEY = "personal-assistant-safe-memory";
const MEMORY_INITIALIZED_KEY = "personal-assistant-safe-memory-state";
const SAFE_STARTER_PROFILE = `I am the creator and owner of this Personal Assistant. Use English by default unless I request another language.

I value warm, respectful, direct, practical answers with honest limits, clear next steps, and constructive feedback rather than exaggerated praise. Help me turn broad ambitions into a small number of focused, measurable priorities without being discouraging or overwhelming.

My current work includes learning, writing, research, software projects, and professional planning. When relevant, offer concise help with study planning, project planning, writing, research structure, technical problem-solving, product ideas, and professional presentation.

Do not assume access to files, private accounts, personal records, or external services unless I explicitly select or connect them. Be supportive and conversational, but do not act as a romantic, marital, or sexual partner.`;

function readInitialMemory() {
  const saved = window.localStorage.getItem(MEMORY_STORAGE_KEY);
  if (saved?.trim()) return saved;
  return window.localStorage.getItem(MEMORY_INITIALIZED_KEY) === "cleared" ? "" : SAFE_STARTER_PROFILE;
}
const taskModes: ModeOption[] = [
  { id: "chat", label: "Chat", runnerMode: "Chat", description: "Normal local conversation with the Ollama model.", availability: "Ready locally", icon: Bot },
  { id: "agent", label: "Agent", runnerMode: "Agent", description: "Focused workspace work using an optional local OpenManus adapter.", availability: "Task template", icon: BrainCircuit },
  { id: "website", label: "Build website", runnerMode: "Website", description: "Prepare or execute a local website or app change.", availability: "Ready locally", prompt: "Create or improve a local website. First inspect the approved workspace and state a short plan before changing files.", icon: Monitor },
  { id: "research", label: "Research", runnerMode: "Research", description: "Use selected sources and files only; no unapproved browsing claim.", availability: "Task template", prompt: "Research this question using the selected source context and explicitly attached files. Separate evidence from assumptions.", icon: Search },
  { id: "documents", label: "Documents", runnerMode: "Documents", description: "Review, draft, or transform selected workspace documents.", availability: "Ready locally", prompt: "Review the selected documents and provide a clear, structured result.", icon: FileText },
  { id: "data", label: "Data", runnerMode: "Data", description: "Analyse selected CSV, spreadsheet, or data files.", availability: "Task template", prompt: "Analyse the selected data files. State the source files, transformations, findings, and limitations.", icon: ChartNoAxesCombined },
  { id: "media", label: "Media", runnerMode: "Media", description: "Prepare or analyse an explicitly selected media task.", availability: "Task template", prompt: "Prepare a local media workflow for the selected files. Do not claim cloud generation is configured.", icon: Film },
  { id: "schedule", label: "Schedule", runnerMode: "Schedule", description: "Draft a schedule plan; it will not run automatically yet.", availability: "Planning only", prompt: "Draft a safe local schedule plan for this request, including trigger, approval point, and how to stop it. Do not create or run it.", icon: CalendarClock },
  { id: "slides", label: "Create slides", runnerMode: "Documents", description: "Create a local presentation brief or slide outline from selected material.", availability: "Task template", prompt: "Create a presentation outline from the selected context, including audience, slide titles, visual direction, and speaker-note prompts.", icon: Presentation },
  { id: "design", label: "Design", runnerMode: "Media", description: "Create an image or design brief for an available local workflow.", availability: "Task template", prompt: "Create a precise design brief for this request, including layout, palette, typography, assets, and review criteria. Do not claim image generation is connected.", icon: Palette },
  { id: "games", label: "Create games", runnerMode: "Website", description: "Plan or build a local browser-game task in the workspace.", availability: "Task template", prompt: "Plan a small browser game for the approved workspace. State gameplay loop, controls, files, and a test plan before implementation.", icon: Gamepad2 },
  { id: "apps", label: "Develop apps", runnerMode: "Website", description: "Prepare an application-oriented local build task.", availability: "Task template", prompt: "Turn this into a scoped local application build plan with screens, data model, implementation steps, and test criteria.", icon: Smartphone },
  { id: "video", label: "Video", runnerMode: "Media", description: "Write a structured video concept; generation needs a configured provider.", availability: "Task template", prompt: "Create a complete video treatment: objective, audience, shot list, narration, assets, and production checklist. Do not claim video generation is configured.", icon: Film },
  { id: "spreadsheet", label: "Spreadsheet", runnerMode: "Data", description: "Prepare an analysis or reporting workflow for selected sheets.", availability: "Task template", prompt: "Create a spreadsheet analysis plan for the selected files: inputs, calculations, validation checks, tables, and final report layout.", icon: Table2 },
  { id: "visualization", label: "Visualization", runnerMode: "Data", description: "Turn selected data into a chart or dashboard specification.", availability: "Task template", prompt: "Recommend useful charts or a dashboard for the selected data. Explain why each chart fits, list required fields, and state data limitations.", icon: ChartNoAxesCombined },
  { id: "audio", label: "Audio", runnerMode: "Media", description: "Prepare transcription or voice/audio work from selected files.", availability: "Task template", prompt: "Create a local audio workflow for the selected files, including transcription or analysis steps and a review checklist. Do not claim an audio provider is connected.", icon: AudioLines },
  { id: "playbook", label: "Playbook", runnerMode: "Agent", description: "Build a reusable local step-by-step task method.", availability: "Task template", prompt: "Create a reusable playbook for this task: inputs, ordered steps, approvals, output format, and failure handling.", icon: ListChecks },
];
const quickModes = taskModes.slice(0, 8);
function mergeTaskHistory(remote: RemoteTask[], cached: RemoteTask[]) {
  const byId = new Map<string, RemoteTask>();
  for (const item of cached) {
    const restarted = item.status === "Running" ? {
      ...item,
      status: "Cancelled" as const,
      assistant_message: "This earlier request was interrupted when the local Personal Assistant bridge restarted.",
      error_message: "The local bridge restarted before this request completed.",
      ended_at: item.ended_at ?? Date.now() / 1000,
    } : item;
    const excerptOnly = restarted.attachment_summary?.some((status) => status.includes("excerpt shortened"));
    byId.set(item.id, excerptOnly ? { ...restarted, assistant_message: `Earlier response — excerpt only, not a full-document analysis.\n\n${restarted.assistant_message}` } : restarted);
  }
  for (const item of remote) byId.set(item.id, item);
  return Array.from(byId.values()).sort((a, b) => b.started_at - a.started_at).slice(0, 40);
}
const sources: Source[] = [
  { id: "local-files", kind: "Document", title: "Selected files", subtitle: "Attach a file when you want it analysed", badge: "Private", content: ["Files are available only after you choose them. The assistant does not scan your device.", "PDFs with embedded selectable text, DOCX, and supported text files can be read locally."] },
  { id: "project-brief", kind: "Reference", title: "Project brief", subtitle: "Use a short user-written goal or specification", badge: "Optional", content: ["Write a short project brief in the message box or attach it as a file.", "Confirm sources and intended changes before asking Agent mode to work in the approved workspace."] },
  { id: "public-reference", kind: "Website", title: "Public reference", subtitle: "Use only a URL you explicitly provide", badge: "Optional", content: ["A public URL is not accessed automatically. Add concrete text or an approved integration before relying on external data."] },
];

function AssistantAvatar({ className, alt }: { className: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <span className={`assistant-avatar assistant-avatar--fallback ${className}`} aria-label={alt || undefined}>PA</span>;
  return <img className={`assistant-avatar ${className}`} src={AVATAR_URL} alt={alt} onError={() => setFailed(true)} />;
}

export default function Home() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [selectedSourceId, setSelectedSourceId] = useState("local-files");
  const [draft, setDraft] = useState("");
  const [reply, setReply] = useState("");
  const [bridgeOnline, setBridgeOnline] = useState(false);
  const [bridgeMessage, setBridgeMessage] = useState("Checking local bridge…");
  const [tasks, setTasks] = useState<RemoteTask[]>(() => {
    try { return JSON.parse(window.localStorage.getItem(HISTORY_STORAGE_KEY) ?? "[]") as RemoteTask[]; } catch { return []; }
  });
  const [sessionTaskIds, setSessionTaskIds] = useState<string[]>(() => {
    try { return JSON.parse(window.localStorage.getItem(SESSION_STORAGE_KEY) ?? "[]") as string[]; } catch { return []; }
  });
  const [sourceSearch, setSourceSearch] = useState("");
  const [showSources, setShowSources] = useState(false);
  const [showStarterLibrary, setShowStarterLibrary] = useState(false);
  const [panelView, setPanelView] = useState<"context" | "connections" | "memory" | "pdf">("context");
  const [mode, setMode] = useState<ModeOption>(taskModes[0]);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [uploading, setUploading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [githubToken, setGithubToken] = useState("");
  const [supabaseUrl, setSupabaseUrl] = useState("");
  const [supabaseKey, setSupabaseKey] = useState("");
  const [renderKey, setRenderKey] = useState("");
  const [testingConnection, setTestingConnection] = useState<string | null>(null);
  const [memoryDraft, setMemoryDraft] = useState(readInitialMemory);
  const [savedMemory, setSavedMemory] = useState(readInitialMemory);
  const [pdfPassword, setPdfPassword] = useState("");
  const [pdfWorking, setPdfWorking] = useState<PdfOperation | null>(null);
  const [pdfResult, setPdfResult] = useState<PdfResult | null>(null);
  const threadEnd = useRef<HTMLDivElement | null>(null);
  const fileInput = useRef<HTMLInputElement | null>(null);
  const composerInput = useRef<HTMLTextAreaElement | null>(null);
  const speechEngine = useRef<SpeechEngine | null>(null);
  const bridgeInstance = useRef<string>("");
  const selectedSource = sources.find((item) => item.id === selectedSourceId) ?? sources[0];
  const sessionTasks = useMemo(() => tasks.filter((task) => sessionTaskIds.includes(task.id)).sort((a, b) => a.started_at - b.started_at), [tasks, sessionTaskIds]);
  const recentTasks = useMemo(() => tasks.slice(0, 7), [tasks]);
  const activeTask = sessionTasks.find((task) => task.status === "Running");
  const visibleSources = useMemo(() => sources.filter((source) => source.title.toLowerCase().includes(sourceSearch.toLowerCase())).slice(0, showSources ? undefined : 5), [sourceSearch, showSources]);

  const refresh = async () => {
    try {
      const [statusResponse, tasksResponse, connectionsResponse] = await Promise.all([fetch(`${BRIDGE_URL}/api/status`), fetch(`${BRIDGE_URL}/api/tasks`), fetch(`${BRIDGE_URL}/api/connections`)]);
      if (!statusResponse.ok || !tasksResponse.ok || !connectionsResponse.ok) throw new Error("Bridge unavailable");
      const [status, taskList, connectionList] = await Promise.all([statusResponse.json(), tasksResponse.json(), connectionsResponse.json()]);
      if (bridgeInstance.current && status.bridge_instance_id && bridgeInstance.current !== status.bridge_instance_id) {
        setAttachments([]);
        toast("Personal Assistant restarted", { description: "Choose your file again before sending; the previous upload reference is no longer active." });
      }
      if (status.bridge_instance_id) bridgeInstance.current = status.bridge_instance_id;
      setBridgeOnline(Boolean(status.online));
      setBridgeMessage(status.active_task ? "Working locally" : `Ready · ${status.chat_model || "local model"}`);
      setTasks((previous) => mergeTaskHistory(taskList.tasks ?? [], previous));
      setConnections(connectionList.connections ?? []);
    } catch {
      setBridgeOnline(false);
      setBridgeMessage("Local bridge is offline");
    }
  };

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 1200);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    const existingMemory = window.localStorage.getItem(MEMORY_STORAGE_KEY);
    if (!existingMemory?.trim() && window.localStorage.getItem(MEMORY_INITIALIZED_KEY) !== "cleared") {
      window.localStorage.setItem(MEMORY_STORAGE_KEY, SAFE_STARTER_PROFILE);
      window.localStorage.setItem(MEMORY_INITIALIZED_KEY, "starter");
    }
  }, []);
  useEffect(() => { threadEnd.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [sessionTasks.length, activeTask?.output, activeTask?.assistant_message]);
  useEffect(() => { window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(sessionTaskIds)); }, [sessionTaskIds]);
  useEffect(() => { window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(tasks.slice(0, 40))); }, [tasks]);

  const saveMemory = () => {
    const trimmed = memoryDraft.trim().slice(0, 1600);
    window.localStorage.setItem(MEMORY_STORAGE_KEY, trimmed);
    window.localStorage.setItem(MEMORY_INITIALIZED_KEY, trimmed ? "custom" : "cleared");
    setSavedMemory(trimmed);
    toast(trimmed ? "Personal memory saved locally" : "Personal memory cleared", { description: "Only the preferences you chose are used as chat context on this browser." });
  };

  const clearMemory = () => { setMemoryDraft(""); window.localStorage.removeItem(MEMORY_STORAGE_KEY); window.localStorage.setItem(MEMORY_INITIALIZED_KEY, "cleared"); setSavedMemory(""); toast("Personal memory deleted from this browser"); };
  const restoreStarterProfile = () => { window.localStorage.setItem(MEMORY_STORAGE_KEY, SAFE_STARTER_PROFILE); window.localStorage.setItem(MEMORY_INITIALIZED_KEY, "starter"); setMemoryDraft(SAFE_STARTER_PROFILE); setSavedMemory(SAFE_STARTER_PROFILE); toast("Starter profile restored locally", { description: "Review or edit it anytime from Memory." }); };

  const startNewChat = () => {
    setSessionTaskIds([]);
    setDraft("");
    setReply("");
    setAttachments([]);
    setMode(taskModes[0]);
    setPanelView("context");
    setShowStarterLibrary(false);
    setSidebarOpen(false);
    window.setTimeout(() => composerInput.current?.focus(), 80);
    toast("New personal chat", { description: "The composer is ready. Previous local tasks stay available in Recent activity." });
  };

  const restoreTask = (taskId: string) => {
    setSessionTaskIds([taskId]);
    setShowStarterLibrary(false);
    setPanelView("context");
    setSidebarOpen(false);
    window.setTimeout(() => threadEnd.current?.scrollIntoView({ behavior: "smooth", block: "end" }), 50);
  };

  const chooseMode = (nextMode: ModeOption, usePrompt = false) => {
    setMode(nextMode);
    setShowStarterLibrary(false);
    if (usePrompt && nextMode.prompt) setDraft(nextMode.prompt);
    window.setTimeout(() => composerInput.current?.focus(), 40);
  };

  const sendTask = async () => {
    const task = draft.trim();
    if (!task) return;
    if (!bridgeOnline) { toast("Local bridge is offline", { description: "Run Start-LocalAgentDesk.ps1, then refresh this page." }); return; }
    if (activeTask) { toast("One local request is already running", { description: "Wait for it to finish, stop it, or answer its question first." }); return; }
    const history = sessionTasks.flatMap((item) => {
      const turns: { role: "user" | "assistant"; content: string }[] = [{ role: "user", content: item.title }];
      if (item.mode === "Chat" && item.assistant_message && item.status === "Completed") turns.push({ role: "assistant", content: item.assistant_message });
      return turns;
    });
    try {
      const response = await fetch(`${BRIDGE_URL}/api/tasks`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task, mode: mode.runnerMode, source: `${mode.label} · ${selectedSource.title}`, attachment_ids: attachments.map((item) => item.id), history, memory_context: savedMemory }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.detail ?? "Could not start this local request");
      setDraft("");
      setAttachments([]);
      setTasks((previous) => [data.task, ...previous]);
      setSessionTaskIds((previous) => [...previous, data.task.id]);
      toast(mode.runnerMode === "Chat" ? "Local chat sent" : "Local agent started", { description: mode.runnerMode === "Chat" ? "The local Ollama reply will appear as a normal chat message." : "A clean task summary will appear when the agent completes." });
    } catch (error) {
      toast("Request was not started", { description: error instanceof Error ? error.message : "Unknown local bridge error" });
    }
  };

  const submitReply = async () => {
    if (!activeTask || !reply.trim()) return;
    try {
      const response = await fetch(`${BRIDGE_URL}/api/tasks/${activeTask.id}/reply`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: reply.trim() }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail ?? "Could not send reply");
      setReply("");
      setTasks((previous) => previous.map((item) => item.id === activeTask.id ? data.task : item));
    } catch (error) { toast("Reply was not sent", { description: error instanceof Error ? error.message : "Unknown local bridge error" }); }
  };

  const addAttachments = async (files: FileList | null) => {
    if (!files?.length) return;
    if (!bridgeOnline) { toast("Local bridge is offline", { description: "Start Personal Assistant before choosing files." }); return; }
    setUploading(true);
    const completed: Attachment[] = [];
    for (const file of Array.from(files)) {
      try {
        const response = await fetch(`${BRIDGE_URL}/api/attachments`, { method: "POST", headers: { "Content-Type": file.type || "application/octet-stream", "X-Personal-Assistant-Filename": encodeURIComponent(file.name) }, body: file });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.detail ?? `Could not attach ${file.name}`);
        completed.push(data.attachment as Attachment);
      } catch (error) { toast("Attachment was not added", { description: error instanceof Error ? error.message : "Unknown local bridge error" }); }
    }
    setAttachments((previous) => [...previous, ...completed]);
    setUploading(false);
    if (completed.length) toast(`${completed.length} file${completed.length === 1 ? "" : "s"} attached`, { description: "Each selected file was copied to the approved workspace only." });
  };

  const startDictation = () => {
    const speechWindow = window as Window & { SpeechRecognition?: new () => SpeechEngine; webkitSpeechRecognition?: new () => SpeechEngine };
    const Engine = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!Engine) { toast("Voice dictation is unavailable", { description: "Use Chrome with microphone permission, or type your message." }); return; }
    if (recording) { speechEngine.current?.stop(); return; }
    const engine = new Engine();
    speechEngine.current = engine;
    engine.continuous = false; engine.interimResults = false; engine.lang = "en-US";
    engine.onresult = (event: unknown) => {
      const result = event as { results?: ArrayLike<ArrayLike<{ transcript?: string }>> };
      const transcript = result.results?.[0]?.[0]?.transcript?.trim();
      if (transcript) setDraft((previous) => `${previous}${previous ? " " : ""}${transcript}`);
    };
    engine.onerror = () => { setRecording(false); toast("Voice input is unavailable", { description: "Allow microphone permission if you want to dictate, or type your message instead." }); };
    engine.onend = () => setRecording(false);
    setRecording(true); engine.start();
  };

  const stopTask = async () => {
    if (!activeTask) return;
    try {
      const response = await fetch(`${BRIDGE_URL}/api/tasks/${activeTask.id}/stop`, { method: "POST" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.detail ?? "Could not stop the active request");
      setTasks((previous) => previous.map((item) => item.id === activeTask.id ? data.task : item));
      toast("Local request stopped");
    } catch (error) { toast("Request was not stopped", { description: error instanceof Error ? error.message : "Unknown local bridge error" }); }
  };

  const testConnection = async (kind: "github" | "supabase" | "render") => {
    const body = kind === "github" ? { token: githubToken } : kind === "supabase" ? { url: supabaseUrl, api_key: supabaseKey } : { api_key: renderKey };
    if (Object.values(body).some((value) => !value.trim())) { toast("Connection details are missing", { description: "Enter the required values, then test the connection." }); return; }
    setTestingConnection(kind);
    try {
      const response = await fetch(`${BRIDGE_URL}/api/connections/${kind}/test`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.detail ?? "Connection could not be verified");
      setConnections((items) => [...items.filter((item) => item.id !== kind), data.connection]);
      if (kind === "github") setGithubToken("");
      if (kind === "supabase") { setSupabaseUrl(""); setSupabaseKey(""); }
      if (kind === "render") setRenderKey("");
      toast(`${kind === "github" ? "GitHub" : kind === "supabase" ? "Supabase" : "Render"} verified`, { description: data.connection.detail });
    } catch (error) { toast("Connection was not verified", { description: error instanceof Error ? error.message : "Unknown connection error" }); }
    finally { setTestingConnection(null); }
  };

  const runPdfOperation = async (operation: PdfOperation) => {
    const pdfs = attachments.filter((item) => /\.pdf$/i.test(item.name));
    if (!pdfs.length) { toast("Select a PDF first", { description: "Use the attachment button to choose one PDF, or two or more PDFs for merge." }); return; }
    if (operation !== "merge" && pdfs.length !== 1) { toast("Choose one PDF", { description: `${operation} works with one selected PDF at a time.` }); return; }
    if ((operation === "protect" || operation === "unlock") && !pdfPassword) { toast("PDF password required", { description: operation === "protect" ? "Enter a new password for the generated protected copy." : "Enter the password you already have; this tool does not guess passwords." }); return; }
    setPdfWorking(operation);
    try {
      const response = await fetch(`${BRIDGE_URL}/api/pdf/operate`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ operation, attachment_ids: pdfs.map((item) => item.id), password: pdfPassword }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.detail ?? "PDF operation could not finish");
      setPdfResult(data as PdfResult);
      setPdfPassword("");
      toast("PDF output created", { description: `${operation} completed for ${data.pages} page${data.pages === 1 ? "" : "s"}.` });
    } catch (error) { toast("PDF operation did not finish", { description: error instanceof Error ? error.message : "Unknown local PDF error" }); }
    finally { setPdfWorking(null); }
  };

  return <div className="chat-shell">
    <aside className={`chat-rail ${sidebarOpen ? "chat-rail--open" : ""}`}>
      <div className="chat-brand"><AssistantAvatar className="assistant-avatar--brand" alt="Personal Assistant avatar" /><div><small>YOUR PRIVATE</small><strong>Personal Assistant</strong></div></div>
      <button className="rail-close" onClick={() => setSidebarOpen(false)}><X size={18} /></button>
      <button className="rail-new" onClick={startNewChat}><Plus size={16} /> New chat</button>
      <p className="rail-label">CURRENT CHAT</p>
      <button className="chat-history chat-history--selected" onClick={() => { setPanelView("context"); composerInput.current?.focus(); }}><span><Sparkles size={14} /></span><div><strong>Personal chat</strong><small>{sessionTasks.length ? `${sessionTasks.length} message${sessionTasks.length === 1 ? "" : "s"}` : "Ready to chat"}</small></div><ChevronRight size={15} /></button>
      <p className="rail-label rail-label--recent">RECENT ACTIVITY</p>
      {recentTasks.map((task) => <button className="chat-history" key={task.id} onClick={() => restoreTask(task.id)}><span>{task.mode === "Chat" ? <Clock3 size={14} /> : <ListChecks size={14} />}</span><div><strong>{task.title}</strong><small>{task.status} · {task.mode}</small></div><ChevronRight size={14} /></button>)}
      <p className="rail-label rail-label--project">WORKSPACE</p>
      <button className="rail-context" onClick={() => { setPanelView("context"); setSelectedSourceId("local-files"); }}><FileText size={15} /> Selected files</button>
      <button className="rail-context" onClick={() => { setPanelView("context"); setSelectedSourceId("project-brief"); }}><FolderOpen size={15} /> Project brief</button>
      <button className="rail-context" onClick={() => { setPanelView("context"); setShowSources(true); }}><Globe2 size={15} /> Public references</button>
      <button className="rail-context" onClick={() => setPanelView("connections")}><Cable size={15} /> Connections</button>
      <button className="rail-context" onClick={() => setPanelView("memory")}><BrainCircuit size={15} /> Memory</button>
      <button className="rail-context" onClick={() => setPanelView("pdf")}><FileText size={15} /> PDF tools</button>
      <div className="rail-foot"><div className="rail-safe"><ShieldCheck size={14} /> Your files stay selected</div><p>Only files you choose enter the workspace. Connection keys are used for a one-time test and are not saved.</p><button onClick={() => setPanelView("memory")}><AssistantAvatar className="assistant-avatar--mini" alt="" /><div><strong>Personal Assistant</strong><small>{savedMemory ? "Memory saved locally" : "Memory is off"}</small></div><ChevronDown size={15} /></button></div>
    </aside>
    <button className="chat-backdrop" onClick={() => setSidebarOpen(false)} aria-label="Close navigation" />
    <main className="chat-main">
      <header className="chat-topbar"><button className="chat-menu" onClick={() => setSidebarOpen(true)}><Menu size={19} /></button><div className="chat-title"><strong>Personal Assistant</strong><span>A thoughtful, private workspace on your computer</span></div><div className="chat-runtime"><span className={bridgeOnline ? "runtime-pill runtime-pill--online" : "runtime-pill"}><i /> {bridgeOnline ? "Assistant ready" : "Assistant offline"}</span><button onClick={() => setPanelView("pdf")} title="Open PDF tools"><FileText size={17} /></button><button onClick={() => setPanelView(panelView === "connections" ? "context" : "connections")} title="Open connections"><PanelRight size={17} /></button></div></header>
      <div className="chat-layout">
        <section className="chat-thread">
          <div className="thread-intro"><p>PERSONAL {mode.runnerMode === "Chat" ? "CHAT" : "TASK"} SPACE</p><h1>{sessionTasks.length ? "Let’s keep going." : "How can I help\nyou today?"}</h1><span>{mode.runnerMode === "Chat" ? "Ask naturally. I can read the text from selected supported files and answer from it." : `${mode.label} works only in the approved local workspace, with clear progress while it runs.`}</span><div className="mode-row">{quickModes.map((item) => <button key={item.id} className={mode.id === item.id ? "mode-chip mode-chip--selected" : "mode-chip"} onClick={() => chooseMode(item)}>{item.label}</button>)}<button className="mode-chip" onClick={() => setShowStarterLibrary((value) => !value)}>More ways to help <ChevronRight size={12} /></button></div></div>
          {mode.id === "agent" && <section className="agent-mode-card"><div><p>SCOPED LOCAL AGENT</p><h2>Run one clear workspace task.</h2><span>Agent mode uses an optional local adapter, shows live progress, and stops with a readable result or diagnostic.</span><ul><li><CheckCircle2 size={13} /> Uses the selected workspace and files only</li><li><CheckCircle2 size={13} /> Runs one task at a time with a Stop control</li><li><CheckCircle2 size={13} /> Does not connect accounts or scan your computer</li></ul></div><button onClick={() => { setDraft("Review the approved workspace for this task. First state a short plan, then complete the focused work and list the files changed."); composerInput.current?.focus(); }}>Prepare agent brief <ArrowUp size={14} /></button></section>}
          {showStarterLibrary && <StarterLibrary mode={mode} onChoose={(item) => chooseMode(item, true)} />}
          {!sessionTasks.length && <article className="chat-bubble chat-bubble--agent assistant-welcome"><AssistantAvatar className="assistant-avatar--message" alt="Personal Assistant avatar" /><div><strong>{mode.runnerMode === "Chat" ? "Personal Assistant" : "Personal task workspace"}</strong><p>{mode.runnerMode === "Chat" ? "Share a question, or attach a PDF with embedded text, text file, CSV, or DOCX file and ask me about it. I will say clearly whether I could read it." : "Give one focused instruction. I will use selected files and the approved workspace only."}</p><div className="context-pill"><FileText size={13} /> {selectedSource.title}</div></div></article>}
          {sessionTasks.map((task) => <ConversationTask key={task.id} task={task} />)}
          {activeTask?.awaiting_input && <article className="human-request"><div><CircleAlert size={17} /><strong>Agent needs your answer</strong></div><p>{activeTask.input_prompt || "The local agent paused for a response."}</p><div className="human-reply"><textarea value={reply} onChange={(event) => setReply(event.target.value)} placeholder="Type your answer for the local agent…" /><button onClick={submitReply}>Send reply <ArrowUp size={15} /></button></div></article>}
          <div ref={threadEnd} />
        </section>
          {panelView !== "context" && <div className="utility-overlay" role="dialog" aria-modal="true"><button className="utility-backdrop" onClick={() => setPanelView("context")} aria-label="Close utility panel" /><div className="utility-window"><button className="utility-close" onClick={() => setPanelView("context")}><X size={15} /> Close</button>{panelView === "connections" ? <ConnectionsPanel connections={connections} githubToken={githubToken} setGithubToken={setGithubToken} supabaseUrl={supabaseUrl} setSupabaseUrl={setSupabaseUrl} supabaseKey={supabaseKey} setSupabaseKey={setSupabaseKey} renderKey={renderKey} setRenderKey={setRenderKey} testing={testingConnection} onTest={testConnection} onPickFiles={() => fileInput.current?.click()} /> : panelView === "memory" ? <MemoryPanel draft={memoryDraft} setDraft={setMemoryDraft} hasSavedMemory={Boolean(savedMemory)} onSave={saveMemory} onClear={clearMemory} onRestore={restoreStarterProfile} /> : <PdfWorkbench attachments={attachments} password={pdfPassword} setPassword={setPdfPassword} working={pdfWorking} result={pdfResult} onRun={runPdfOperation} onPickFiles={() => fileInput.current?.click()} />}</div></div>}
      </div>
      <footer className="chat-composer"><input ref={fileInput} className="hidden-file-input" type="file" multiple onChange={(event) => { void addAttachments(event.target.files); event.currentTarget.value = ""; }} /><div className="attachment-row">{attachments.map((attachment) => <span key={attachment.id} className={attachment.requires_confirmation ? "attachment-chip attachment-chip--caution" : "attachment-chip"}><Paperclip size={12} /> {attachment.name}{attachment.requires_confirmation && " · withheld"}<button onClick={() => setAttachments((items) => items.filter((item) => item.id !== attachment.id))}><X size={12} /></button></span>)}{attachments.some((item) => /\.(pdf|docx|txt|md|csv|json)$/i.test(item.name)) && <button className="full-document-action" onClick={() => { setMode(taskModes[0]); setDraft("Read this whole document and send me a detailed English report. Do not use only the first page."); composerInput.current?.focus(); }}>Analyze full document <FileText size={12} /></button>}{uploading && <span className="attachment-chip">Adding your selected file…</span>}</div><div className="composer-shell"><button className="composer-attach" onClick={() => fileInput.current?.click()} title="Attach a local file"><Plus size={18} /></button><button className="composer-tool" onClick={() => setPanelView("context")} title="Choose source context"><FileText size={17} /></button><button className="composer-tool" onClick={() => setPanelView("connections")} title="Open connections"><Github size={17} /></button><button className="composer-tool" onClick={() => setShowStarterLibrary(true)} title="Open task starters"><Bolt size={17} /></button><button className="composer-tool" onClick={() => fileInput.current?.click()} title="Choose a document, spreadsheet, or media file"><Monitor size={17} /></button><textarea ref={composerInput} id="chat-input" value={draft} onChange={(event) => { setDraft(event.target.value); event.currentTarget.style.height = "auto"; event.currentTarget.style.height = `${Math.min(Math.max(event.currentTarget.scrollHeight, 48), 180)}px`; }} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void sendTask(); } }} placeholder="Message your personal assistant…" /><button className={recording ? "composer-tool composer-tool--recording" : "composer-tool"} onClick={startDictation} title="Voice dictation"><Mic size={18} /></button>{activeTask ? <button className="composer-stop" onClick={() => void stopTask()} title="Stop active request"><StopCircle size={18} /></button> : <button className="composer-send" onClick={() => void sendTask()} disabled={!draft.trim() || !bridgeOnline}><ArrowUp size={18} /></button>}</div><div className="composer-notes"><span><LockKeyhole size={12} /> Full-document analysis processes selected PDF embedded text, DOCX, and supported text sections; scanned PDFs still need OCR</span><span>{mode.availability} · Enter to send</span></div></footer>
    </main>
  </div>;
}

function StarterLibrary({ mode, onChoose }: { mode: ModeOption; onChoose: (item: ModeOption) => void }) {
  return <section className="starter-library"><div className="starter-head"><div><p>TASK STARTERS</p><h2>Pick a real local path</h2></div><span>{mode.label} selected</span></div><div className="starter-grid">{taskModes.map((item) => { const Icon = item.icon; return <button key={item.id} className={item.id === mode.id ? "starter-card starter-card--selected" : "starter-card"} onClick={() => onChoose(item)}><Icon size={17} /><strong>{item.label}</strong><p>{item.description}</p><span>{item.availability}</span></button>; })}</div></section>;
}

function ContextPanel({ selectedSource, visibleSources, sourceSearch, setSourceSearch, selectSource, showSources, toggleSources, bridgeMessage, activeTask }: { selectedSource: Source; visibleSources: Source[]; sourceSearch: string; setSourceSearch: (value: string) => void; selectSource: (id: string) => void; showSources: boolean; toggleSources: () => void; bridgeMessage: string; activeTask?: RemoteTask }) {
  return <aside className="chat-context-panel"><div className="panel-head"><div><p>CONTEXT</p><h2>Selected source</h2></div><Search size={16} /></div><label className="context-search"><Search size={14} /><input value={sourceSearch} onChange={(event) => setSourceSearch(event.target.value)} placeholder="Find a source" /></label><div className="context-sources">{visibleSources.map((source) => <button key={source.id} className={source.id === selectedSource.id ? "context-source context-source--selected" : "context-source"} onClick={() => selectSource(source.id)}><span>{source.kind === "Website" ? <Globe2 size={15} /> : source.kind === "Reference" ? <FolderOpen size={15} /> : <FileText size={15} />}</span><div><strong>{source.title}</strong><small>{source.subtitle}</small></div><ChevronRight size={14} /></button>)}</div><button className="context-more" onClick={toggleSources}>{showSources ? "Show fewer sources" : `Show all ${sources.length} sources`} <ChevronRight size={14} /></button><div className="source-preview"><div><p>SOURCE NOTES</p><span>{selectedSource.badge}</span></div>{selectedSource.content.slice(0, 2).map((paragraph, index) => <p key={index}>{paragraph}</p>)}{selectedSource.href && <a href={selectedSource.href} target="_blank" rel="noreferrer">Open public site <ExternalLink size={12} /></a>}</div><div className="runner-status"><div><Sparkles size={16} /><span>LOCAL STATUS</span></div><strong>{bridgeMessage}</strong><p>{activeTask ? `${activeTask.status}: ${activeTask.title}` : "No request is running."}</p>{activeTask?.status === "Running" && <span className="working-line"><i /> Working locally</span>}</div></aside>;
}

function MemoryPanel({ draft, setDraft, hasSavedMemory, onSave, onClear, onRestore }: { draft: string; setDraft: (value: string) => void; hasSavedMemory: boolean; onSave: () => void; onClear: () => void; onRestore: () => void }) {
  return <aside className="chat-context-panel memory-panel"><div className="panel-head"><div><p>PRIVATE MEMORY</p><h2>How I can support you</h2></div><BrainCircuit size={16} /></div><p className="connections-intro">Your local starter profile is used in future direct chats on this browser. It is editable and removable at any time.</p><div className="memory-safe-note"><ShieldCheck size={15} /><span>The profile includes safe context such as your preferred name, creator/owner role, active projects, language, work style, and goals. It excludes passwords, identity numbers, addresses, health records, and relationship or sexual instructions.</span></div><label className="memory-editor-label">Local personalization profile<textarea value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={1600} placeholder="Add safe preferences you want remembered for direct local chat." /></label><p className="memory-count">{draft.length}/1600 characters · {hasSavedMemory ? "Active for direct chat" : "Off"}</p><div className="memory-actions"><button className="connection-action" onClick={onSave}>Save profile locally <CheckCircle2 size={14} /></button><button className="memory-clear" onClick={onRestore}>Restore starter profile</button><button className="memory-clear" onClick={onClear}>Delete memory</button></div><div className="memory-boundary"><strong>Communication boundary</strong><p>Personal Assistant can be kind, attentive, and supportive. It does not take a romantic, marital, or sexual role.</p></div></aside>;
}

function PdfWorkbench({ attachments, password, setPassword, working, result, onRun, onPickFiles }: { attachments: Attachment[]; password: string; setPassword: (value: string) => void; working: PdfOperation | null; result: PdfResult | null; onRun: (operation: PdfOperation) => void; onPickFiles: () => void }) {
  const pdfs = attachments.filter((item) => /\.pdf$/i.test(item.name));
  const actions: Array<{ id: PdfOperation; label: string; note: string }> = [
    { id: "merge", label: "Merge PDFs", note: "Combine selected PDFs in their selected order." },
    { id: "split", label: "Split PDF", note: "Create a ZIP with one PDF per page." },
    { id: "rotate", label: "Rotate PDF", note: "Rotate every page 90° clockwise." },
    { id: "extract_text", label: "PDF to text", note: "Extract embedded selectable text to TXT." },
    { id: "protect", label: "Protect PDF", note: "Create an encrypted copy using a password you choose." },
    { id: "unlock", label: "Unlock with password", note: "Create an unlocked copy only when you provide its existing password." },
  ];
  return <aside className="chat-context-panel pdf-workbench"><div className="panel-head"><div><p>LOCAL PDF WORKBENCH</p><h2>Selected PDF tools</h2></div><FileText size={16} /></div><p className="connections-intro">The actions below were tested locally. Files stay within the approved upload and PDF-output folders.</p><button className="connection-action" onClick={onPickFiles}>Choose PDF files <Plus size={14} /></button><div className="pdf-selected">{pdfs.length ? pdfs.map((item) => <span key={item.id}><FileText size={12} /> {item.name}</span>) : <p>No PDF selected yet.</p>}</div><label className="pdf-password">Password for Protect or Unlock<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Never stored" autoComplete="new-password" /></label><div className="pdf-action-grid">{actions.map((action) => <button key={action.id} disabled={!pdfs.length || Boolean(working)} onClick={() => onRun(action.id)}><strong>{working === action.id ? "Working…" : action.label}</strong><span>{action.note}</span></button>)}</div>{result && <div className="pdf-result"><CheckCircle2 size={15} /><div><strong>{result.operation} completed</strong><p>{result.pages} page{result.pages === 1 ? "" : "s"} processed.</p><a href={`${BRIDGE_URL}${result.download_url}`} download>Download generated output <ExternalLink size={12} /></a></div></div>}<div className="pdf-unavailable"><strong>Needs another local engine</strong><p>Compress, PDF ↔ Word/PPT/Excel, edit/annotate, PDF to JPG, OCR, watermark, signing, redaction, forms, repair, PDF/A, and webpage conversion are not shown as working because this laptop does not currently have the required local engines installed.</p></div></aside>;
}

function ConnectionsPanel({ connections, githubToken, setGithubToken, supabaseUrl, setSupabaseUrl, supabaseKey, setSupabaseKey, renderKey, setRenderKey, testing, onTest, onPickFiles }: { connections: Connection[]; githubToken: string; setGithubToken: (value: string) => void; supabaseUrl: string; setSupabaseUrl: (value: string) => void; supabaseKey: string; setSupabaseKey: (value: string) => void; renderKey: string; setRenderKey: (value: string) => void; testing: string | null; onTest: (kind: "github" | "supabase" | "render") => void; onPickFiles: () => void }) {
  const statusFor = (id: Connection["id"]) => connections.find((item) => item.id === id);
  return <aside className="chat-context-panel connections-panel"><div className="panel-head"><div><p>CONNECTIONS</p><h2>Test a service safely</h2></div><Cable size={16} /></div><p className="connections-intro">This bridge can validate a connection but does not save keys or give the agent automatic access. Configure one service at a time.</p><ConnectionCard title="Local files" icon={<FolderOpen size={16} />} connection={statusFor("files")}><button className="connection-action" onClick={onPickFiles}>Choose files <Plus size={14} /></button></ConnectionCard><div className="connection-boundary"><ShieldCheck size={15} /><div><strong>Full-laptop scanning is off</strong><p>Personal Assistant can use only files you select. It will not take unrestricted access to every disk or private folder.</p></div></div><ConnectionCard title="GitHub" icon={<Github size={16} />} connection={statusFor("github")}><label>Fine-grained personal access token<input value={githubToken} onChange={(event) => setGithubToken(event.target.value)} type="password" autoComplete="off" placeholder="Paste token only to verify" /></label><button className="connection-action" disabled={testing === "github"} onClick={() => onTest("github")}>{testing === "github" ? "Testing…" : "Test GitHub"} <KeyRound size={14} /></button></ConnectionCard><ConnectionCard title="Supabase" icon={<CheckCircle2 size={16} />} connection={statusFor("supabase")}><label>Project URL<input value={supabaseUrl} onChange={(event) => setSupabaseUrl(event.target.value)} type="url" placeholder="https://project-ref.supabase.co" /></label><label>Publishable or anon key<input value={supabaseKey} onChange={(event) => setSupabaseKey(event.target.value)} type="password" autoComplete="off" placeholder="Key used only for this test" /></label><button className="connection-action" disabled={testing === "supabase"} onClick={() => onTest("supabase")}>{testing === "supabase" ? "Testing…" : "Test Supabase"} <KeyRound size={14} /></button></ConnectionCard><ConnectionCard title="Render" icon={<Monitor size={16} />} connection={statusFor("render")}><label>Render API key<input value={renderKey} onChange={(event) => setRenderKey(event.target.value)} type="password" autoComplete="off" placeholder="Key used only for this test" /></label><button className="connection-action" disabled={testing === "render"} onClick={() => onTest("render")}>{testing === "render" ? "Testing…" : "Test Render"} <KeyRound size={14} /></button></ConnectionCard><section className="notification-setup"><div><AudioLines size={15} /><strong>Delivery notifications</strong></div><p>Email, Telegram, and similar delivery are not connected. A working sender requires you to choose a provider and explicitly supply its credentials or authorize an account; this bridge will not send messages automatically.</p></section></aside>;
}

function ConnectionCard({ title, icon, connection, children }: { title: string; icon: React.ReactNode; connection?: Connection; children: React.ReactNode }) {
  const verified = connection?.status === "Verified for setup" || connection?.status === "Available";
  return <section className="connection-card"><div className="connection-card-head"><span>{icon}</span><div><strong>{title}</strong><small className={verified ? "connection-state connection-state--verified" : "connection-state"}>{connection?.status || "Not connected"}</small></div></div><p>{connection?.detail}</p>{children}</section>;
}

function ConversationTask({ task }: { task: RemoteTask }) {
  const isChat = task.mode === "Chat";
  const isRunning = task.status === "Running";
  const summary = task.assistant_message || (task.status === "Cancelled" ? "You stopped this local request." : task.status === "Failed" ? "This local request did not complete. Open activity details for the short diagnostic message." : isRunning ? (isChat ? "Thinking with the local Ollama model…" : "The local agent is working in the approved workspace…") : "The local request completed.");
  const outdatedDocumentReport = Boolean(task.progress_total) && !isRunning && task.document_report_version !== 2;
  const reportFile = task.document_report_path?.split(/[\\/]/).pop();
  const isFullDocument = Boolean(task.progress_total);
  return <><article className="chat-bubble chat-bubble--user"><div><p>{task.title}</p><span><FileText size={12} /> {task.source}</span></div></article><article className={isChat ? "chat-bubble chat-bubble--agent chat-bubble--reply" : "chat-bubble chat-bubble--agent chat-bubble--output"}><AssistantAvatar className="assistant-avatar--message" alt="Personal Assistant avatar" /><div>{isChat ? <><strong>Personal Assistant</strong><TaskProgress task={task} />{outdatedDocumentReport && <div className="report-refresh-note">This is an older report from before the English and duplicate-section correction. Run the document again for the corrected format.</div>}{isFullDocument ? <><div className="complete-document-actions">{reportFile && <a href={`${BRIDGE_URL}/api/reports/${encodeURIComponent(reportFile)}`} download><FileText size={13} /> Download full report</a>}<span>All readable sections remain available below.</span></div><details className="complete-document"><summary>Read complete report in chat</summary><FormattedReply content={summary} /></details></> : <FormattedReply content={summary} />}</> : <><div className="output-title"><strong>Personal Assistant</strong><span className={isRunning ? "output-state output-state--running" : task.status === "Completed" ? "output-state output-state--done" : "output-state output-state--failed"}>{isRunning ? "Working" : task.status}</span></div><TaskProgress task={task} /><FormattedReply content={summary} /></>}{task.attachment_summary?.length ? <div className="file-read-status">{task.attachment_summary.map((item) => <span key={item}><CheckCircle2 size={12} /> {item}</span>)}</div> : null}{(task.status === "Failed" || (!isChat && task.output)) && <details className="technical-log"><summary>{isChat ? "View short diagnostic" : "View activity details"}</summary><pre>{task.error_message || task.output}</pre></details>}</div></article></>;
}

function FormattedReply({ content }: { content: string }) {
  const blocks = content.trim().split(/\n{2,}/).filter(Boolean);
  return <div className="assistant-reply">{blocks.map((block, index) => {
    const lines = block.split("\n").filter(Boolean);
    const heading = lines.length === 1 && /^#{1,3}\s+/.test(lines[0]);
    const numbered = lines.every((line) => /^\d+[.)]\s+/.test(line));
    const bullets = lines.every((line) => /^[-*]\s+/.test(line));
    if (heading) return <h3 key={index}>{lines[0].replace(/^#{1,3}\s+/, "").replace(/\*\*/g, "")}</h3>;
    if (numbered) return <ol key={index}>{lines.map((line, item) => <li key={item}>{line.replace(/^\d+[.)]\s+/, "").replace(/\*\*/g, "")}</li>)}</ol>;
    if (bullets) return <ul key={index}>{lines.map((line, item) => <li key={item}>{line.replace(/^[-*]\s+/, "").replace(/\*\*/g, "")}</li>)}</ul>;
    return <p key={index}>{lines.join(" ").replace(/\*\*/g, "")}</p>;
  })}</div>;
}

function TaskProgress({ task }: { task: RemoteTask }) {
  const isChat = task.mode === "Chat";
  const complete = task.status === "Completed";
  const cancelled = task.status === "Cancelled" || task.status === "Failed";
  const fullDocument = Boolean(task.progress_total);
  const labels = fullDocument ? ["Full text extracted", task.progress_detail || "Analyzing document", complete ? "Complete report" : "Writing report"] : isChat ? ["Message received", task.attachment_summary?.length ? "Reading selected file" : "Thinking through request", "Writing reply"] : ["Task received", "Working locally", "Result ready"];
  const activeIndex = complete ? 2 : cancelled ? 1 : 1;
  return <><div className={`task-progress ${complete ? "task-progress--done" : cancelled ? "task-progress--ended" : ""}`} aria-label={`Task progress: ${task.status}`}>{labels.map((label, index) => <div key={label} className={index < activeIndex || complete ? "progress-step progress-step--done" : index === activeIndex ? "progress-step progress-step--active" : "progress-step"}><i>{index < activeIndex || complete ? "✓" : index + 1}</i><span>{label}</span></div>)}</div>{fullDocument && <p className="document-coverage">{task.status === "Running" ? `Coverage in progress: ${task.progress_current || 0}/${task.progress_total} sections` : task.status === "Completed" ? `Coverage complete: ${task.progress_total} readable sections analyzed.` : `Coverage incomplete: ${task.progress_current || 0}/${task.progress_total} sections analyzed.`}{task.document_report_path ? ` · Saved locally: ${task.document_report_path}` : ""}</p>}</>;
}
