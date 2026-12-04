import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  ArrowUpRight,
  ArrowRight,
  Plus,
  Search,
  Mic,
  Telescope,
  Settings2,
  PanelLeftClose,
  Globe2,
  Building2,
  Radio,
  FolderOpen,
  FileText,
  Command,
  BookOpen,
  SlidersHorizontal,
  X,
  ChevronDown,
  ChevronLeft,
  Clock3,
  Download,
  Upload,
  Check,
  LoaderCircle,
  CircleHelp,
  Link2,
  Play,
  Square,
  ExternalLink,
  Users,
  Network,
  ShieldCheck,
  MoreHorizontal,
  AlertCircle,
  Paperclip,
  RefreshCw,
  Lock,
  LockOpen,
  Compass,
  Trash2,
  MessageCircleQuestion,
  History,
  Moon,
  Sun,
  Monitor,
} from "./icons";
import { useTheme } from "./theme";
import ClarifyPanel from "./ClarifyPanel";
import VoiceAssistant from "./VoiceAssistant";
import UsageLimits from "./UsageLimits";
import EvidencePanel, { ClaimBadge, claimLabels } from "./EvidencePanel";
import { endsRow, marksApply, placeClaims } from "./claimPlacement";
import { ClaimMarks, blockLines, hasParagraph } from "./ClaimMarks";
import { ClaimNotes, useClaimHighlights } from "./claimNotes";
import AskPanel from "./AskPanel";
import VersionsPanel from "./VersionsPanel";
import { relatedRuns } from "./related";
import VoicesPanel from "./VoicesPanel";
import {
  depthHints,
  depthLabels,
  depthLimits,
  depths,
  type Depth,
} from "../shared/depth";
import { depthForMinutes, type VoiceCommand } from "../shared/voice-commands";
import { researchLimits } from "../shared/depth";
import { classifySource, monthsOld } from "../shared/sources";
import { deletable, isActive as activeRun, statusLabel } from "./status";
import Overview from "./OriginalOverview";
import SearchDialog from "./SearchDialog";
import Select from "./Select";
import { Arc } from "loading-dev";
import AsciiField from "./AsciiField";
import MiddleTruncate, { displayUrl } from "./MiddleTruncate";
import SlideConfirm from "./SlideConfirm";
import {
  Mascot,
  agentState,
  authorOf,
  crmProfile,
  director,
  directorState,
  profileFor,
  reviewer,
  teamFor,
} from "./agents";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { api, download, openaiUnlock } from "./api";
import DownloadMenu from "./DownloadMenu";
import {
  choiceLabels,
  formatFromBrief,
  formatLabels,
  type OutputChoice,
} from "../shared/formats";
import {
  workflowLabels,
  type ClaimStatus,
  type Run,
  type Workflow,
  type Configuration,
  type ProviderId,
  type SourceKind,
  sourceKindLabels,
} from "../shared/types";

const EvidenceRadar = lazy(() => import("./EvidenceRadar"));
type Page = "research" | "reports" | "monitors" | "connections" | "about";
const isActive = activeRun;
const icons = {
  general: Compass,
  market: Globe2,
  sales: Building2,
  monitor: Radio,
};
const date = (value: string) =>
  new Intl.DateTimeFormat("en-IN", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));

function Status({ run }: { run: Run }) {
  return (
    <span className={`status ${run.status}`}>
      <span />
      {statusLabel(run)}
    </span>
  );
}
function Mark({ small = false }: { small?: boolean }) {
  return (
    <svg
      className={small ? "brand-mark small" : "brand-mark"}
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="18" cy="18" r="11" stroke="currentColor" strokeWidth="3.2" />
      <circle cx="18" cy="18" r="3.4" fill="currentColor" />
      <circle cx="30.5" cy="8.5" r="3" fill="currentColor" />
    </svg>
  );
}
function Modal({
  title,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const node = box.current;
    const focusable = () =>
      Array.from(
        node?.querySelectorAll<HTMLElement>(
          "button, input, textarea, select, a[href]",
        ) ?? [],
      ).filter(
        (el) =>
          !el.hasAttribute("disabled") &&
          el.tabIndex >= 0 &&
          el.getClientRects().length > 0,
      );
    focusable()[0]?.focus();
    const handler = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        document.querySelector("[data-research-select-content]")
      )
        return;
      if (e.key === "Escape") closeRef.current();
      if (e.key === "Tab") {
        const els = focusable();
        if (e.shiftKey && document.activeElement === els[0]) {
          e.preventDefault();
          els.at(-1)?.focus();
        } else if (!e.shiftKey && document.activeElement === els.at(-1)) {
          e.preventDefault();
          els[0]?.focus();
        }
      }
    };
    document.addEventListener("keydown", handler);
    return () => {
      document.removeEventListener("keydown", handler);
      previous?.focus();
    };
  }, []);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={box}
        className={`modal ${wide ? "wide" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <header>
          <h2>{title}</h2>
          <button
            className="icon-button"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}

export default function App() {
  const [searchOpen, setSearchOpen] = useState(false);
  const [initialBrief, setInitialBrief] = useState("");
  const [initialTitle, setInitialTitle] = useState("");
  const [initialDepth, setInitialDepth] = useState<Depth>();
  const [initialMinutes, setInitialMinutes] = useState<number>();
  const [initialTokens, setInitialTokens] = useState<number>();
  const [collapsed, setCollapsed] = useState(false);
  const [page, setPage] = useState<Page>("research");
  const [runs, setRuns] = useState<Run[]>([]);
  const [config, setConfig] = useState<Configuration>();
  const [selected, setSelected] = useState<Run>();
  const [newWorkflow, setNewWorkflow] = useState<Workflow>();
  const [settings, setSettings] = useState(false);
  const [help, setHelp] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [error, setError] = useState("");
  const [connectionError, setConnectionError] = useState("");
  const [loading, setLoading] = useState(true);
  const [sidebar, setSidebar] = useState(false);
  const [token, setToken] = useState("");
  const [locked, setLocked] = useState(false);
  const theme = useTheme();
  const nextTheme =
    theme.choice === "system"
      ? "dark"
      : theme.choice === "dark"
        ? "light"
        : "system";
  const [pendingDelete, setPendingDelete] = useState<Run>();
  const [deleting, setDeleting] = useState(false);
  async function confirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await api(`/runs/${pendingDelete.id}`, { method: "DELETE" });
      if (selectedId.current === pendingDelete.id) setSelected(undefined);
      setPendingDelete(undefined);
      void refresh();
    } catch (e) {
      setError((e as Error).message);
      setPendingDelete(undefined);
    } finally {
      setDeleting(false);
    }
  }
  const selectedId = useRef<string | undefined>(undefined);
  selectedId.current = selected?.id;
  async function refresh() {
    try {
      const [c, r] = await Promise.all([
        api<Configuration>("/config"),
        api<Run[]>("/runs"),
      ]);
      setConfig(c);
      setRuns(r);
      setLocked(false);
      setConnectionError("");
      if (selectedId.current) {
        const detail = await api<Run>("/runs/" + selectedId.current);
        if (selectedId.current === detail.id) setSelected(detail);
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : "Could not connect";
      if (message.includes("access token")) setLocked(true);
      else setConnectionError(message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), 2500);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === "k") {
        event.preventDefault();
        setSearchOpen((value) => !value);
      }
      if (event.key === "Escape") setSidebar(false);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);
  const navigate = (next: Page) => {
    setPage(next);
    setSelected(undefined);
    setSidebar(false);
    setQuery("");
    setFilter("all");
  };
  const open = async (id: string) => {
    try {
      setSelected(await api<Run>("/runs/" + id));
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const changed = (run: Run) => {
    setSelected(run);
    void refresh();
  };
  /**
   * Actions the voice assistant asks for. They use the same API as the
   * buttons, so the server's rules still apply; errors are thrown back so the
   * assistant can say what went wrong.
   */
  async function runCommand(c: VoiceCommand): Promise<string> {
    const list = await api<Run[]>("/runs").catch(() => runs);
    const current = selectedId.current
      ? list.find((r) => r.id === selectedId.current)
      : undefined;
    const pick = (test: (r: Run) => boolean) =>
      current && test(current) ? current : list.find(test);
    const show = async (run: Run) => {
      setPage("research");
      setSidebar(false);
      changed(await api<Run>("/runs/" + run.id).catch(() => run));
    };
    switch (c.name) {
      case "start_research": {
        if (!c.title || !c.brief || c.brief.length < 15)
          throw new Error(
            "I need a title and a clear research question first.",
          );
        const providers = config?.providers ?? [];
        const openaiLocked =
          (config?.openaiAccess ?? "open") !== "open" && !openaiUnlock.get();
        if (c.provider === "openai" && openaiLocked)
          throw new Error(
            "OpenAI is locked on this workspace. Unlock it in the research form, or use Google.",
          );
        let provider: ProviderId =
          c.provider ?? config?.defaultProvider ?? "google";
        if (provider === "openai" && openaiLocked) provider = "google";
        const ready = providers.find((p) => p.id === provider)?.ready;
        if (!c.depth && !c.minutes && !c.tokens)
          throw new Error(
            "Agree the scope first: ask how long or how deep it should go (for example a 5-minute quick scan), then try again with that.",
          );
        const depth =
          c.depth ?? (c.minutes ? depthForMinutes(c.minutes) : "quick");
        const limits = researchLimits(provider, {
          depth: c.depth,
          minutes: c.minutes,
          tokens: c.tokens,
        });
        const workflow = c.workflow ?? "general";
        const run = await api<Run>("/runs", {
          method: "POST",
          body: JSON.stringify({
            title: c.title.length >= 3 ? c.title : `${c.title} research`,
            workflow,
            brief: c.brief,
            icp: workflow === "sales" ? c.brief : "",
            mode: ready ? "live" : "demo",
            provider,
            depth,
            maxMinutes: limits.minutes,
            maxTokens: limits.tokens,
            outputFormat: c.deliverable ?? "auto",
            community: workflow !== "sales" && Boolean(c.community),
            // The conversation already settled the scope, so start straight
            // away unless the person wants Octo's planning questions.
            clarify: Boolean(c.askQuestions),
          }),
        });
        setNewWorkflow(undefined);
        await show(run);
        return `${c.askQuestions ? "Opened" : "Started"} "${run.title}"${ready ? "" : " in demo mode, because no live provider is set up"}: ${depthLabels[depth]}, up to ${run.maxMinutes} minute${run.maxMinutes === 1 ? "" : "s"} and ${Math.round(run.maxTokens / 1000)}k tokens${c.askQuestions ? ". Octo is preparing its questions" : ""}. It is open on screen.`;
      }
      case "submit_research_form": {
        if (!newWorkflowRef.current)
          throw new Error("No research form is open.");
        const result = await new Promise<string>((resolve) =>
          window.dispatchEvent(
            new CustomEvent("octo:submit-research", { detail: resolve }),
          ),
        );
        if (!result.startsWith("Submitted")) throw new Error(result);
        return result;
      }
      case "start_from_plan": {
        const run = pick((r) => r.status === "awaiting_input");
        if (!run) throw new Error("No research is waiting for answers.");
        await api(`/runs/${run.id}/answers`, {
          method: "POST",
          body: JSON.stringify({ answers: [], extraContext: c.note }),
        });
        await show(run);
        return `Started "${run.title}"${c.note ? " with your answers" : ""}.`;
      }
      case "cancel_research": {
        const run = pick((r) => isActive(r) || r.status === "awaiting_input");
        if (!run) throw new Error("Nothing is running right now.");
        await api(`/runs/${run.id}/cancel`, { method: "POST", body: "{}" });
        await show(run);
        return `Stopping "${run.title}". Anything written so far is kept.`;
      }
      case "continue_research": {
        const run = pick((r) => r.status === "partial");
        if (!run)
          throw new Error("No research has a partial report to continue.");
        await api(`/runs/${run.id}/continue`, {
          method: "POST",
          body: JSON.stringify({ note: c.note }),
        });
        await show(run);
        return `Continuing "${run.title}".`;
      }
      case "follow_up": {
        if (!current)
          throw new Error("Open the research you want changed first.");
        if (!c.message || c.message.length < 5)
          throw new Error("Tell me what to change in the report.");
        await api(`/runs/${current.id}/followup`, {
          method: "POST",
          body: JSON.stringify({ message: c.message }),
        });
        await show(current);
        return `Sent to the agent. "${current.title}" is being revised.`;
      }
      case "open_research": {
        const words = (t: string) =>
          new Set(t.toLowerCase().match(/[a-z0-9\u0900-\u0dff]+/g) ?? []);
        const want = words(c.title ?? "");
        const scored = list
          .map((r) => {
            const have = words(r.title);
            let hits = 0;
            want.forEach((w) => have.has(w) && hits++);
            return { r, score: want.size ? hits / want.size : 0 };
          })
          .sort((a, b) => b.score - a.score);
        if (!scored[0] || scored[0].score < 0.34)
          throw new Error(
            `I couldn't find that. Research here: ${
              list
                .slice(0, 8)
                .map((r) => r.title)
                .join("; ") || "none yet"
            }.`,
          );
        await show(scored[0].r);
        return `Opened "${scored[0].r.title}".`;
      }
      case "go_to": {
        if (c.page === "settings") {
          setSettings(true);
          return "Opened settings.";
        }
        if (c.page === "help") {
          setHelp(true);
          return "Opened help.";
        }
        const pages: Record<string, Page> = {
          "all research": "research",
          reports: "reports",
          "ongoing research": "monitors",
          connections: "connections",
        };
        navigate(pages[c.page ?? "all research"] ?? "research");
        return `Opened ${c.page ?? "all research"}.`;
      }
      case "download_report": {
        const run = current?.report.trim()
          ? current
          : list.find((r) => r.report.trim());
        if (!run)
          throw new Error("There is no finished report to download yet.");
        const format = c.format ?? "pdf";
        await download(
          `/runs/${run.id}/export?format=${format}`,
          `${run.title.replace(/[^a-zA-Z0-9-]+/g, "-").replace(/^-|-$/g, "")}.${format}`,
        );
        return `Downloading "${run.title}" as ${format.toUpperCase()}.`;
      }
      case "check_evidence": {
        const run = current?.report.trim() ? current : undefined;
        if (!run) throw new Error("Open a finished report first.");
        await api(`/runs/${run.id}/evidence`, { method: "POST", body: "{}" });
        await show(run);
        return `Checking the citations in "${run.title}" again.`;
      }
      case "ask_research": {
        const run = current?.report.trim() ? current : undefined;
        if (!run) throw new Error("Open a finished report first.");
        if (!c.question) throw new Error("What should I ask the report?");
        const updated = await api<Run>(`/runs/${run.id}/ask`, {
          method: "POST",
          body: JSON.stringify({ question: c.question }),
        });
        changed(updated);
        const answer = updated.questions?.at(-1);
        if (!answer) throw new Error("No answer came back.");
        const coverage =
          answer.coverage === "covered"
            ? "The report covers this."
            : answer.coverage === "partly"
              ? "The report only partly covers this."
              : "The report does not cover this.";
        return `${coverage} ${answer.answer}`.slice(0, 1500);
      }
      case "refresh_research":
      case "challenge_report": {
        const run = current?.report.trim() ? current : undefined;
        if (!run) throw new Error("Open a finished report first.");
        const path = c.name === "refresh_research" ? "refresh" : "challenge";
        await api(`/runs/${run.id}/${path}`, {
          method: "POST",
          body: JSON.stringify({ note: c.note }),
        });
        await show(run);
        return c.name === "refresh_research"
          ? `Refreshing "${run.title}". The current report is kept as a version.`
          : `The agent is now challenging "${run.title}" and will revise it.`;
      }
      case "gather_voices": {
        if (!current) throw new Error("Open the research first.");
        await api(`/runs/${current.id}/community`, {
          method: "POST",
          body: "{}",
        });
        await show(current);
        return `Gathering Reddit and Hacker News discussions for "${current.title}".`;
      }
      case "schedule_checks": {
        if (!current) throw new Error("Open the research first.");
        await api(`/runs/${current.id}/schedule`, {
          method: "POST",
          body: JSON.stringify({
            intervalHours: c.everyHours ?? 24,
            remainingChecks: c.checks ?? 3,
          }),
        });
        await show(current);
        return c.checks === 0
          ? `Stopped scheduled checks for "${current.title}".`
          : `"${current.title}" will be checked every ${c.everyHours ?? 24} hours, ${c.checks ?? 3} times.`;
      }
      case "save_note": {
        if (!current) throw new Error("Open the research first.");
        if (!c.note) throw new Error("What should the note say?");
        const notes = [current.notes.trim(), c.note].filter(Boolean).join("\n");
        await api(`/runs/${current.id}/notes`, {
          method: "PATCH",
          body: JSON.stringify({ notes }),
        });
        await show(current);
        return "Added to the notes.";
      }
      case "set_theme": {
        theme.setChoice(c.theme ?? "system");
        return `Switched to ${c.theme === "system" ? "the system theme" : `${c.theme ?? "system"} mode`}.`;
      }
      default:
        // Screen actions (click, type, choose, scroll, key) run in the voice layer.
        throw new Error(`"${c.name}" is not an app action.`);
    }
  }
  const commandRef = useRef(runCommand);
  commandRef.current = runCommand;
  const newWorkflowRef = useRef(newWorkflow);
  newWorkflowRef.current = newWorkflow;
  const counts = {
    active: runs.filter(isActive).length,
    reports: runs.filter((r) => r.status === "completed").length,
    sources: runs.reduce((n, r) => n + r.sources.length, 0),
  };
  const listed = runs
    .filter((r) =>
      page === "reports"
        ? r.status === "completed"
        : page === "monitors"
          ? r.workflow === "monitor"
          : true,
    )
    .filter(
      (r) =>
        (filter === "all" || r.workflow === filter) &&
        `${r.title} ${r.brief}`.toLowerCase().includes(query.toLowerCase()),
    );
  return (
    <div className={`app-shell ${collapsed ? "rail-collapsed" : ""}`}>
      <aside className={`sidebar ${sidebar ? "open" : ""}`}>
        <a
          className="brand"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            navigate("research");
          }}
        >
          <Mark />
          <div>
            Octo<span>RESEARCH WORKSPACE</span>
          </div>
        </a>
        <div className="workspace-switch">
          <div className="workspace-avatar">P</div>
          <div>
            Personal workspace
            <span>
              {config?.deployment === "vercel"
                ? "Hosted · Vercel"
                : "Local · self-hosted"}
            </span>
          </div>
          <ChevronDown size={15} />
        </div>
        <button
          className="primary sidebar-new"
          onClick={() => setNewWorkflow("market")}
        >
          <Plus size={17} />
          New research
          <ArrowUpRight size={14} />
        </button>
        <div className="nav-label">WORKSPACE</div>
        <nav aria-label="Main navigation">
          <button
            className={page === "research" && !selected ? "active" : ""}
            onClick={() => navigate("research")}
          >
            <Search size={18} />
            All research<span>{runs.length}</span>
          </button>
          <button
            className={page === "reports" && !selected ? "active" : ""}
            onClick={() => navigate("reports")}
          >
            <BookOpen size={18} />
            Reports<span>{counts.reports}</span>
          </button>
          <button
            className={page === "monitors" && !selected ? "active" : ""}
            onClick={() => navigate("monitors")}
          >
            <Radio size={18} />
            Ongoing research
          </button>
          <button
            className={page === "connections" && !selected ? "active" : ""}
            onClick={() => navigate("connections")}
          >
            <Network size={18} />
            Connections
          </button>
          <button
            className={page === "about" && !selected ? "active" : ""}
            onClick={() => navigate("about")}
          >
            <Telescope size={18} />
            About Octo
          </button>
        </nav>
        <div className="nav-label recent-label">RECENT RESEARCH</div>
        <div className="recent-links">
          {runs.slice(0, 4).map((r) => (
            <button
              key={r.id}
              className={selected?.id === r.id ? "selected" : ""}
              onClick={() => void open(r.id)}
            >
              <FileText size={15} />
              <span>{r.title}</span>
            </button>
          ))}
          {!runs.length && <p>Your research will appear here.</p>}
        </div>
        <div className="sidebar-bottom">
          <div className="engine-card">
            <div>
              <span
                className={`connection-dot ${config?.liveReady ? "connected" : ""}`}
              />
              {config?.liveReady
                ? "API key configured"
                : "Explore in demo mode"}
            </div>
            <p>
              {config?.liveReady
                ? "Choose Google or OpenAI for live research."
                : "Try the workspace. Add your API key when you’re ready."}
            </p>
            <button onClick={() => setSettings(true)}>
              {config?.liveReady ? "View configuration" : "Connect a provider"}
              <ArrowUpRight size={14} />
            </button>
          </div>
          <button className="quiet" onClick={() => setHelp(true)}>
            <CircleHelp size={17} />
            Help & documentation
            <ArrowUpRight size={14} />
          </button>
          <button className="profile" onClick={() => setSettings(true)}>
            <span className="profile-avatar">P</span>
            <div>
              Personal workspace<small>Workspace settings</small>
            </div>
            <Settings2 size={17} />
          </button>
        </div>
      </aside>
      {sidebar && (
        <div className="sidebar-scrim" onClick={() => setSidebar(false)} />
      )}
      <div className="main-shell">
        <header className="topbar">
          <div>
            <button
              className="icon-button navigation-toggle"
              aria-label="Toggle navigation"
              onClick={() => {
                if (window.innerWidth <= 1024) setSidebar(!sidebar);
                else setCollapsed(!collapsed);
              }}
            >
              <PanelLeftClose size={19} />
            </button>
            <span className="breadcrumb">
              Workspace <span>/</span>{" "}
              <b>
                {selected
                  ? selected.title
                  : page === "reports"
                    ? "Reports"
                    : page === "monitors"
                      ? "Ongoing research"
                      : page === "connections"
                        ? "Connections"
                        : page === "about"
                          ? "About Octo"
                          : "All research"}
              </b>
            </span>
          </div>
          <div className="top-actions">
            <button
              className="global-search"
              onClick={() => setSearchOpen(true)}
              aria-label="Search workspace"
            >
              <Search size={15} />
              <span>Search workspace</span>
              <kbd>Ctrl K</kbd>
            </button>
            <span className="local-pill">
              {config?.deployment === "vercel"
                ? "Hosted workspace"
                : "Local workspace"}
            </span>
            <button
              className="icon-button"
              onClick={() => theme.setChoice(nextTheme)}
              aria-label={`Theme: ${theme.choice}. Switch to ${nextTheme}`}
              title={`Theme: ${theme.choice === "system" ? "system" : theme.choice} · click for ${nextTheme}`}
            >
              {theme.choice === "dark" ? (
                <Moon size={18} />
              ) : theme.choice === "light" ? (
                <Sun size={18} />
              ) : (
                <Monitor size={18} />
              )}
            </button>
            <button
              className="icon-button help-button"
              onClick={() => setHelp(true)}
              aria-label="Help"
            >
              <CircleHelp size={18} />
            </button>
            <button
              className="icon-button"
              onClick={() => setSettings(true)}
              aria-label="Settings"
            >
              <Settings2 size={18} />
            </button>
          </div>
        </header>
        {(error || connectionError) && (
          <div className="error-bar" role="alert">
            <AlertCircle size={17} />
            {error || connectionError}
            <button
              onClick={() => {
                setError("");
                setConnectionError("");
              }}
              aria-label="Dismiss error"
            >
              <X size={16} />
            </button>
          </div>
        )}
        {locked ? (
          <main className="content">
            <div className="empty">
              <ShieldCheck size={32} />
              <h1>Unlock your workspace</h1>
              <p>Enter the APP_TOKEN configured on this server.</p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sessionStorage.setItem("workspace-token", token);
                  void refresh();
                }}
              >
                <input
                  aria-label="Workspace access token"
                  type="password"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                />
                <button className="primary">Unlock workspace</button>
              </form>
            </div>
          </main>
        ) : selected ? (
          <RunDetail
            run={selected}
            config={config}
            onBack={() => setSelected(undefined)}
            onChange={changed}
            onError={setError}
            onDelete={setPendingDelete}
          />
        ) : page === "connections" ? (
          <Connections config={config} onSettings={() => setSettings(true)} />
        ) : (
          <Overview
            page={page}
            runs={runs}
            listed={listed}
            config={config}
            loading={loading}
            query={query}
            filter={filter}
            setQuery={setQuery}
            setFilter={setFilter}
            onCreate={(workflow, brief = "", depth) => {
              setInitialBrief(brief);
              setInitialDepth(depth);
              setNewWorkflow(workflow);
            }}
            onOpen={(id) => void open(id)}
            onDelete={setPendingDelete}
            onSettings={() => setSettings(true)}
          />
        )}
      </div>
      <SearchDialog
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        runs={runs}
        onOpen={(id) => void open(id)}
        onCreate={(workflow) => {
          setInitialBrief("");
          setNewWorkflow(workflow);
        }}
        onSettings={() => setSettings(true)}
      />
      {newWorkflow && (
        <NewResearch
          key={`${newWorkflow}:${initialTitle}:${initialBrief.length}:${initialDepth ?? ""}:${initialMinutes ?? ""}:${initialTokens ?? ""}`}
          workflow={newWorkflow}
          initialBrief={initialBrief}
          initialTitle={initialTitle}
          initialDepth={initialDepth}
          initialMinutes={initialMinutes}
          initialTokens={initialTokens}
          config={config}
          runs={runs}
          onClose={() => {
            setNewWorkflow(undefined);
            setInitialBrief("");
            setInitialTitle("");
            setInitialDepth(undefined);
            setInitialMinutes(undefined);
            setInitialTokens(undefined);
          }}
          onCreated={(run) => {
            setNewWorkflow(undefined);
            setInitialBrief("");
            setInitialTitle("");
            setInitialDepth(undefined);
            setInitialMinutes(undefined);
            setInitialTokens(undefined);
            setPage("research");
            changed(run);
          }}
        />
      )}
      <nav className="bottom-bar" aria-label="Main navigation (phone)">
        {(
          [
            ["research", "Home", Search],
            ["reports", "Reports", BookOpen],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            className={page === key && !selected ? "active" : ""}
            aria-current={page === key && !selected ? "page" : undefined}
            onClick={() => navigate(key)}
          >
            <Icon size={22} />
            {label}
          </button>
        ))}
        <button
          className="bottom-mic"
          aria-label="Talk to Octo"
          onClick={() => window.dispatchEvent(new Event("octo:voice-open"))}
        >
          <Mic size={24} />
        </button>
        <button
          className={page === "monitors" && !selected ? "active" : ""}
          onClick={() => navigate("monitors")}
        >
          <Radio size={22} />
          Ongoing
        </button>
        <button onClick={() => setSidebar(true)}>
          <MoreHorizontal size={22} />
          More
        </button>
      </nav>
      <VoiceAssistant
        config={config}
        context={{
          runId: selected?.id,
          page: selected ? "research detail" : page,
        }}
        onPrepareResearch={(action) => {
          setInitialTitle(action.title);
          setInitialBrief(action.brief);
          setInitialDepth(action.depth);
          setInitialMinutes(action.minutes);
          setInitialTokens(action.tokens);
          setNewWorkflow(action.workflow);
        }}
        onCommand={(command) => commandRef.current(command)}
      />
      {pendingDelete && (
        <Modal
          title="Delete this research?"
          onClose={() => setPendingDelete(undefined)}
        >
          <div className="modal-body">
            <p>
              <b>{pendingDelete.title}</b> and its report, notes and activity
              will be removed from this workspace. This cannot be undone.
            </p>
            {pendingDelete.mode === "live" && (
              <p className="muted">
                Saved sessions in your{" "}
                {pendingDelete.provider === "google" ? "Google" : "OpenAI"}{" "}
                project are not deleted; manage them there if needed.
              </p>
            )}
          </div>
          <footer className="modal-footer">
            <button
              className="quiet"
              onClick={() => setPendingDelete(undefined)}
            >
              Cancel
            </button>
            <button
              className="primary danger"
              disabled={deleting}
              onClick={() => void confirmDelete()}
            >
              <Trash2 size={15} />
              Delete research
            </button>
          </footer>
        </Modal>
      )}
      {settings && (
        <Modal title="Workspace settings" onClose={() => setSettings(false)}>
          <div className="modal-body settings-body">
            {(config?.providers ?? []).map((profile) => (
              <div className="setting-status" key={profile.id}>
                <span
                  className={`connection-dot ${profile.ready ? "connected" : ""}`}
                />
                <div>
                  <b>
                    {profile.name} -{" "}
                    {profile.ready ? "key configured" : "not configured"}
                  </b>
                  <p>
                    {profile.model}. Access is verified by a successful live
                    request.
                  </p>
                </div>
              </div>
            ))}
            <h3>Connect Google for testing</h3>
            <p>
              {config?.deployment === "vercel" ? (
                <>
                  Add your Google AI Studio key to the Vercel project’s
                  environment variables, then redeploy. Credentials stay on the
                  server.
                </>
              ) : (
                <>
                  Add your Google AI Studio key to the server's{" "}
                  <code>.env</code>, then restart. Credentials stay on the
                  server.
                </>
              )}
            </p>
            <pre>
              DEFAULT_PROVIDER=google{"\n"}GEMINI_API_KEY=your_key_here{"\n"}
              GEMINI_AGENT=antigravity-preview-09-2026{"\n"}
              GEMINI_MODEL=gemini-3.8-flash
            </pre>
            <p>
              Use a free-tier Google project to test within its quotas. Paid
              projects follow their billing settings. No automatic fallback to
              OpenAI occurs.
            </p>
            <h3>OpenAI remains available</h3>
            <pre>
              OPENAI_API_KEY=your_key_here{"\n"}OPENAI_MODEL=
              {config?.providers?.find((p) => p.id === "openai")?.model ??
                "gpt-6-astra"}
            </pre>
            <p>
              OpenAI requires Agents API access. Existing research keeps its
              original provider.
            </p>
            <div className="setting-line">
              <span>Storage</span>
              <b>
                {config?.storage === "postgres"
                  ? "Postgres · DATABASE_URL"
                  : "Local SQLite · data/research.sqlite"}
              </b>
            </div>
            <div className="setting-line">
              <span>Background work</span>
              <b>
                {config?.deployment === "vercel"
                  ? "Advances while the workspace is open · daily backstop"
                  : "Server worker while it is running"}
              </b>
            </div>
            <div className="setting-line">
              <span>Default agent</span>
              <b>
                {config?.providers?.find((p) => p.id === config.defaultProvider)
                  ?.model ??
                  config?.model ??
                  "Not available"}
              </b>
            </div>
            <div className="setting-line">
              <span>API</span>
              <b>
                {config?.providers?.find((p) => p.id === config.defaultProvider)
                  ?.name ?? "OpenAI Agents API"}
              </b>
            </div>
            <div className="notice">
              <Clock3 size={18} />
              <p>
                Time and token limits request cancellation. Usage reporting can
                lag, and tools and sandboxes have separate charges. Use your
                Google or OpenAI project’s quota and billing controls for spend
                management.
              </p>
            </div>
            <a
              className="text-link"
              href="https://developers.openai.com/api/docs/guides/agents-api/quickstart"
              target="_blank"
              rel="noreferrer"
            >
              Open API setup guide
              <ExternalLink size={15} />
            </a>
          </div>
        </Modal>
      )}
      {help && (
        <Modal
          title="Built for questions worth asking"
          onClose={() => setHelp(false)}
        >
          <div className="modal-body settings-body">
            <p>
              Start with a clear brief, choose a workflow, and review the
              evidence before using the results.
            </p>
            <h3>How it works</h3>
            <ol>
              <li>
                A research director plans the work. OpenAI can delegate to
                specialists; Google investigates separate research passes.
              </li>
              <li>
                Specialists use web search and a hosted sandbox to inspect files
                and calculate.
              </li>
              <li>
                The director produces a cited report and structured company
                records.
              </li>
              <li>
                Follow-ups continue the same saved session. Scheduled checks run
                while the server is online.
              </li>
            </ol>
            <h3>Demo and live research</h3>
            <p>
              Demo runs illustrate the workflow with sample output. Live
              research requires a key with access to the selected provider.
              Source quality and model output still need human review.
            </p>
            <div className="help-links">
              <a
                href="https://ai.google.dev/gemini-api/docs/antigravity-agent"
                target="_blank"
                rel="noreferrer"
              >
                Google Antigravity documentation
                <ArrowUpRight size={16} />
              </a>
              <a
                href="https://developers.openai.com/api/docs/guides/agents-api/overview"
                target="_blank"
                rel="noreferrer"
              >
                Agents API documentation
                <ArrowUpRight size={16} />
              </a>
              <a
                href="https://developers.openai.com/api/docs/guides/agents-api/observability"
                target="_blank"
                rel="noreferrer"
              >
                Usage and accounting
                <ArrowUpRight size={16} />
              </a>
              <a
                href="https://platform.openai.com/usage"
                target="_blank"
                rel="noreferrer"
              >
                OpenAI project usage
                <ArrowUpRight size={16} />
              </a>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

/**
 * Marks a horizontally scrolling strip with more-left / more-right classes so
 * CSS can fade the edge that hides more content.
 */
function scrollHint(el: HTMLElement | null) {
  if (!el || el.dataset.scrollHint) return;
  el.dataset.scrollHint = "1";
  const update = () => {
    el.classList.toggle("more-left", el.scrollLeft > 4);
    el.classList.toggle(
      "more-right",
      el.scrollLeft + el.clientWidth < el.scrollWidth - 4,
    );
  };
  el.addEventListener("scroll", update, { passive: true });
  new ResizeObserver(update).observe(el);
  update();
}

const formatMinutes = (n: number) =>
  n >= 60 && n % 60 === 0
    ? `${n / 60} hour${n > 60 ? "s" : ""}`
    : `${n} minute${n === 1 ? "" : "s"}`;
const formatTokens = (n: number) =>
  n >= 1_000_000 ? `${n / 1_000_000}M` : `${n / 1000}k`;

function NewResearch({
  workflow,
  initialBrief = "",
  initialTitle = "",
  initialDepth,
  initialMinutes,
  initialTokens,
  config,
  runs = [],
  onClose,
  onCreated,
}: {
  workflow: Workflow;
  initialBrief?: string;
  initialTitle?: string;
  initialDepth?: Depth;
  initialMinutes?: number;
  initialTokens?: number;
  config?: Configuration;
  runs?: Run[];
  onClose: () => void;
  onCreated: (run: Run) => void;
}) {
  const [kind, setKind] = useState(workflow);
  const [title, setTitle] = useState(
    initialTitle ||
      (initialBrief ? initialBrief.replace(/\s+/g, " ").slice(0, 80) : ""),
  );
  const [brief, setBrief] = useState(initialBrief);
  const [icp, setIcp] = useState("");
  const [count, setCount] = useState(10);
  const [outputFormat, setOutputFormat] = useState<OutputChoice>("auto");
  const autoFormat =
    formatFromBrief(brief) ?? (kind === "sales" ? "csv" : "pdf");
  const profiles = config?.providers ?? [
    {
      id: "openai" as const,
      name: "OpenAI Agents API",
      ready: Boolean(config?.liveReady),
      model: config?.model ?? "",
    },
  ];
  const [provider, setProvider] = useState<ProviderId>(() =>
    (config?.defaultProvider ?? "openai") === "openai" &&
    (config?.openaiAccess ?? "open") !== "open" &&
    !openaiUnlock.get()
      ? "google"
      : (config?.defaultProvider ?? "openai"),
  );
  const profile = profiles.find((p) => p.id === provider);
  const gated = (config?.openaiAccess ?? "open") !== "open";
  const [unlocked, setUnlocked] = useState(Boolean(openaiUnlock.get()));
  const openaiLocked = gated && !unlocked;
  const [mode, setMode] = useState<"demo" | "live">(
    profile?.ready ? "live" : "demo",
  );
  // Depth is chosen by the person (or said to the voice assistant) and sets the limits.
  const [depth, setDepth] = useState<Depth | undefined>(
    initialDepth ??
      (initialMinutes ? depthForMinutes(initialMinutes) : undefined),
  );
  const [depthMissing, setDepthMissing] = useState(false);
  const depthRef = useRef<HTMLFieldSetElement>(null);
  const limitsFor = (id: ProviderId, d: Depth = depth ?? "standard") =>
    depthLimits(id, d);
  // A time or token budget the person named wins over the depth's defaults.
  const initialLimits = researchLimits(provider, {
    depth: initialDepth,
    minutes: initialMinutes,
    tokens: initialTokens,
  });
  const [minutes, setMinutes] = useState(
    initialMinutes || initialTokens
      ? initialLimits.minutes
      : limitsFor(provider).minutes,
  );
  const [tokens, setTokens] = useState(
    initialMinutes || initialTokens
      ? initialLimits.tokens
      : limitsFor(provider).tokens,
  );
  function chooseDepth(d: Depth) {
    setDepth(d);
    setDepthMissing(false);
    setMinutes(limitsFor(provider, d).minutes);
    setTokens(limitsFor(provider, d).tokens);
  }
  const [clarify, setClarify] = useState(true);
  const [buildOn, setBuildOn] = useState<string[]>([]);
  const [community, setCommunity] = useState(false);
  const [prefer, setPrefer] = useState<"balanced" | "primary" | "academic">(
    "balanced",
  );
  const [trust, setTrust] = useState("");
  const [block, setBlock] = useState("");
  const domains = (text: string) =>
    text
      .split(/[\s,]+/)
      .map((d) => d.trim())
      .filter(Boolean)
      .slice(0, 30);
  const related = relatedRuns(runs, title, brief);
  const relatedIds = related.map((r) => r.run.id);
  const chosen = buildOn.filter((id) => relatedIds.includes(id));
  const [interval, setIntervalHours] = useState(24);
  const [checks, setChecks] = useState(3);
  const [files, setFiles] = useState<
    { id: string; name: string; size: number }[]
  >([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  function example() {
    if (kind === "sales") {
      setTitle("India SaaS company shortlist");
      setBrief(
        "Find Indian B2B SaaS companies that could benefit from an analytics platform. Research public company information, hiring signals, and potential needs.",
      );
      setIcp(
        "B2B SaaS companies in India with 50–500 employees, a growing engineering team, and evidence of a data-intensive product. Exclude agencies and consulting firms.",
      );
    } else {
      setTitle("Indian EV charging market");
      setBrief(
        "Research the Indian EV charging market and prepare an investor briefing. Compare companies, public pricing, business models, current regulations, and investment risks. Cite primary sources and identify gaps in the evidence.",
      );
    }
  }
  async function addFile(file: File) {
    setError("");
    if (files.length >= 5) {
      setError("Attach up to five files.");
      return;
    }
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const uploaded = await api<{ id: string; name: string; size: number }>(
        "/uploads",
        { method: "POST", body: form },
      );
      setFiles((prev) => [...prev, uploaded]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }
  const formRef = useRef<HTMLFormElement>(null);
  // The voice assistant can press Continue for the person.
  useEffect(() => {
    const onSubmit = (event: Event) => {
      const done = (event as CustomEvent<(result: string) => void>).detail;
      const form = formRef.current;
      if (!form) return done("No research form is open.");
      if (!depth) {
        setDepthMissing(true);
        return done(
          "The form needs a depth first: ask whether they want a quick scan, standard or a deep dive, then call prepare_research again with it.",
        );
      }
      if (!form.checkValidity()) {
        form.reportValidity();
        return done(
          "The form is incomplete: it needs a title of at least 3 characters and a brief of at least 15.",
        );
      }
      form.requestSubmit();
      done("Submitted the research form.");
    };
    window.addEventListener("octo:submit-research", onSubmit);
    return () => window.removeEventListener("octo:submit-research", onSubmit);
  });
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!depth) {
      setDepthMissing(true);
      depthRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      depthRef.current?.querySelector("button")?.focus({ preventScroll: true });
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      onCreated(
        await api<Run>("/runs", {
          method: "POST",
          body: JSON.stringify({
            title,
            workflow: kind,
            brief,
            icp: kind === "sales" ? icp : "",
            targetCount: count,
            outputFormat,
            mode,
            provider,
            attachmentIds: files.map((f) => f.id),
            depth,
            maxMinutes: minutes,
            maxTokens: tokens,
            clarify,
            buildOn: chosen,
            community: kind !== "sales" && community,
            sourcePolicy: {
              prefer,
              trust: domains(trust),
              block: domains(block),
            },
            intervalHours: interval,
            remainingChecks: kind === "monitor" ? checks : 0,
          }),
        }),
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  }
  return (
    <Modal title="Configure your research" onClose={onClose} wide>
      <form ref={formRef} onSubmit={submit}>
        <div className="modal-body">
          <p className="modal-intro">
            Define the scope, add your context, and choose how far the research
            should go.
          </p>
          <div className="workflow-tabs">
            {(["general", "market", "sales", "monitor"] as Workflow[]).map(
              (w) => {
                const Icon = icons[w];
                return (
                  <button
                    key={w}
                    type="button"
                    aria-pressed={kind === w}
                    className={kind === w ? "selected" : ""}
                    onClick={() => setKind(w)}
                  >
                    <Icon size={17} />
                    {workflowLabels[w]}
                  </button>
                );
              },
            )}
          </div>
          <div className="team-preview">
            <ul className="team-roster" aria-label="Research team">
              <li title={director.role}>
                <Mascot profile={director} size={24} paused label="" />
                <span>{director.name}</span>
              </li>
              <li className="team-roster-planned">
                <span>+ one specialist per area of your brief</span>
              </li>
              <li title={reviewer.role}>
                <Mascot profile={reviewer} size={24} paused label="" />
                <span>{reviewer.name}</span>
              </li>
            </ul>
            <p>
              <b>How the team works</b>
              Research areas are not fixed. Octo reads your brief and files,
              proposes the areas this topic needs, and you choose what to keep
              before any research runs.
              {provider === "google" &&
                " Google runs each area as a pass inside one Antigravity session."}
            </p>
          </div>
          <div className="form-topline">
            <label className="field grow">
              Research title
              <input
                autoComplete="off"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                minLength={3}
                maxLength={140}
                placeholder="e.g. Indian EV charging market"
              />
            </label>
            <button
              type="button"
              className="text-link sample-button"
              onClick={example}
            >
              Use an example
              <ArrowUpRight size={13} />
            </button>
          </div>
          <label className="field">
            Research brief
            <textarea
              value={brief}
              onChange={(e) => setBrief(e.target.value)}
              required
              minLength={15}
              maxLength={20000}
              rows={4}
              placeholder="What would you like to understand? Include geography, scope, comparisons, and the report you need."
            />
          </label>
          <fieldset
            ref={depthRef}
            className={`depth-choice ${depthMissing ? "missing" : ""}`}
            aria-describedby="depth-help"
          >
            <legend>How in-depth should Octo go?</legend>
            <div
              className="depth-options"
              role="radiogroup"
              aria-label="Research depth"
            >
              {depths.map((d) => {
                const l = depthLimits(provider, d);
                return (
                  <button
                    key={d}
                    type="button"
                    role="radio"
                    aria-checked={depth === d}
                    className={depth === d ? "selected" : ""}
                    onClick={() => chooseDepth(d)}
                  >
                    <b>{depthLabels[d]}</b>
                    <span>{depthHints[d]}</span>
                    <small>
                      Up to {formatMinutes(l.minutes)} ·{" "}
                      {formatTokens(l.tokens)} tokens
                    </small>
                  </button>
                );
              })}
            </div>
            <small
              id="depth-help"
              className="field-hint"
              role={depthMissing ? "alert" : undefined}
            >
              {depthMissing
                ? "Choose a depth to continue. It sets the time and token limits."
                : "Sets the time and token limits below. You can still adjust them."}
            </small>
          </fieldset>
          {kind === "sales" && (
            <>
              <label className="field">
                Ideal customer profile
                <textarea
                  value={icp}
                  onChange={(e) => setIcp(e.target.value)}
                  required
                  minLength={15}
                  maxLength={20000}
                  rows={3}
                  placeholder="Describe industry, size, geography, technology, buying signals, and exclusions. If uploading an ICP, explain how the agent should use it."
                />
              </label>
              <label className="field inline-field">
                Target companies
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={count}
                  onChange={(e) => setCount(Number(e.target.value))}
                />
                <small>
                  Up to 100. A small budget may return fewer verified matches.
                </small>
              </label>
            </>
          )}
          <label className="field">
            Deliverable
            <Select
              label="Deliverable"
              value={outputFormat}
              onChange={(value) => setOutputFormat(value as OutputChoice)}
              options={(Object.keys(choiceLabels) as OutputChoice[]).map(
                (value) => ({
                  value,
                  label:
                    value === "auto"
                      ? `${choiceLabels.auto} · ${formatLabels[autoFormat]}`
                      : choiceLabels[value],
                }),
              )}
            />
            <small className="field-hint">
              {outputFormat === "auto"
                ? "Uses the format your brief asks for; otherwise CSV for company lists and PDF for briefings. Every other format stays available to download."
                : "The main download uses this format. Every other format stays available to download."}
            </small>
          </label>
          <div className="file-attach">
            <input
              ref={fileInput}
              type="file"
              accept=".pdf,.csv,.txt,.md,.json,.xlsx,.docx"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void addFile(file);
              }}
            />
            <button
              type="button"
              className="secondary"
              disabled={uploading || files.length >= 5}
              onClick={() => fileInput.current?.click()}
            >
              {uploading ? <Arc size={15} /> : <Paperclip size={15} />}
              Attach context
            </button>
            <span>
              PDF, CSV, documents · {config?.uploadLimitMb ?? 5} MB each · up to
              5 files
            </span>
          </div>
          <div className="attached-files">
            {files.map((f) => (
              <div key={f.id}>
                <FileText size={14} />
                {f.name}
                <button
                  type="button"
                  aria-label={`Remove ${f.name}`}
                  onClick={() => setFiles(files.filter((x) => x.id !== f.id))}
                >
                  <X size={13} />
                </button>
              </div>
            ))}
          </div>
          <label className="field">
            Research provider
            <Select
              label="Research provider"
              value={provider}
              onChange={(value) => {
                setProvider(value as ProviderId);
                setMinutes(limitsFor(value as ProviderId).minutes);
                setTokens(limitsFor(value as ProviderId).tokens);
                if (!profiles.find((p) => p.id === value)?.ready)
                  setMode("demo");
              }}
              options={profiles.map((p) => ({
                value: p.id,
                label:
                  p.id === "openai" && openaiLocked
                    ? `${p.name} · locked`
                    : p.name,
                disabled: p.id === "openai" && openaiLocked,
              }))}
            />
          </label>
          {gated && (
            <OpenAIGate
              access={config?.openaiAccess ?? "open"}
              unlocked={unlocked}
              onUnlock={() => setUnlocked(true)}
              onLock={() => {
                openaiUnlock.clear();
                setUnlocked(false);
                if (provider === "openai") {
                  setProvider("google");
                  if (!profiles.find((p) => p.id === "google")?.ready)
                    setMode("demo");
                }
              }}
            />
          )}
          <div className="run-options">
            <label className="field">
              Run mode
              <Select
                label="Run mode"
                value={mode}
                onChange={(value) => setMode(value as "demo" | "live")}
                options={[
                  { value: "demo", label: "Demo · no API usage" },
                  {
                    value: "live",
                    label: `Live · your ${provider === "google" ? "Google" : "OpenAI"} project`,
                    disabled: !profile?.ready,
                  },
                ]}
              />
            </label>
            <label className="field">
              Time limit (minutes)
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={180}
                step={1}
                required
                value={minutes || ""}
                onChange={(e) => setMinutes(Number(e.target.value))}
                onBlur={() =>
                  setMinutes((m) =>
                    Math.min(180, Math.max(1, Math.round(m || 1))),
                  )
                }
              />
            </label>
            <label className="field">
              Token limit (thousands)
              <input
                type="number"
                inputMode="numeric"
                min={10}
                max={2000}
                step={10}
                required
                value={tokens ? Math.round(tokens / 1000) : ""}
                onChange={(e) => setTokens(Number(e.target.value) * 1000)}
                onBlur={() =>
                  setTokens((t) =>
                    Math.min(
                      2_000_000,
                      Math.max(10_000, Math.round((t || 10_000) / 1000) * 1000),
                    ),
                  )
                }
              />
            </label>
          </div>
          {mode === "live" && minutes < 5 && (
            <p className="field-hint limit-warning" role="status">
              The research agent usually needs at least 5 minutes to save its
              first findings. With {minutes} minute{minutes === 1 ? "" : "s"},
              it may stop before writing anything.
            </p>
          )}
          {kind === "monitor" && (
            <div className="schedule-options">
              <label className="field">
                Check every
                <Select
                  label="Check every"
                  value={String(interval)}
                  onChange={(value) => setIntervalHours(Number(value))}
                  options={[
                    { value: "1", label: "Hour" },
                    { value: "6", label: "6 hours" },
                    { value: "24", label: "Day" },
                    { value: "168", label: "Week" },
                  ]}
                />
              </label>
              <label className="field">
                Follow-up checks
                <input
                  type="number"
                  min={0}
                  max={30}
                  value={checks}
                  onChange={(e) => setChecks(Number(e.target.value))}
                />
              </label>
              <p>
                {config?.deployment === "vercel"
                  ? "Checks reuse the same session. On Vercel they run when the workspace is open or at the daily scheduled backstop (more often on Pro). Every live check incurs API usage."
                  : "Checks reuse the same session while your server is online. Every live check incurs API usage."}
              </p>
            </div>
          )}
          {related.length > 0 && (
            <fieldset className="build-on">
              <legend>
                <History size={15} />
                Build on earlier research
              </legend>
              <p>
                Octo found related work in your workspace. Selected reports are
                given to the agent so it reuses what is known, re-checks what
                may have changed, and skips repeat work.
              </p>
              {related.map(({ run: r, shared }) => (
                <label key={r.id} className="build-on-row">
                  <input
                    type="checkbox"
                    checked={chosen.includes(r.id)}
                    onChange={(e) =>
                      setBuildOn((list) =>
                        e.target.checked
                          ? [...list, r.id]
                          : list.filter((id) => id !== r.id),
                      )
                    }
                  />
                  <span>
                    <b>{r.title}</b>
                    <small>
                      {date(r.updatedAt)} · shares “
                      {shared.slice(0, 3).join(", ")}”
                    </small>
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          {kind !== "sales" && (
            <label className="clarify-toggle">
              <input
                type="checkbox"
                checked={community}
                onChange={(e) => setCommunity(e.target.checked)}
              />
              <Users size={16} />
              <span>
                <b>Include what real people say</b>
                Octo searches Reddit and Hacker News for first-hand experiences,
                quotes them with links, and gives the themes to the research
                agent.
              </span>
            </label>
          )}
          <details className="source-policy">
            <summary>
              <ShieldCheck size={15} />
              Source policy
              <span>
                {prefer === "balanced"
                  ? "Balanced"
                  : prefer === "primary"
                    ? "Primary sources first"
                    : "Research first"}
                {domains(block).length
                  ? ` · ${domains(block).length} blocked`
                  : ""}
              </span>
            </summary>
            <div className="policy-grid">
              <label className="field">
                Prefer
                <Select
                  label="Prefer sources"
                  value={prefer}
                  onChange={(value) => setPrefer(value as typeof prefer)}
                  options={[
                    {
                      value: "balanced",
                      label: "Balanced: best available sources",
                    },
                    {
                      value: "primary",
                      label: "Primary: regulators, filings, official data",
                    },
                    {
                      value: "academic",
                      label: "Research: papers and statistics",
                    },
                  ]}
                />
              </label>
              <label className="field">
                Trust first
                <input
                  value={trust}
                  onChange={(e) => setTrust(e.target.value)}
                  placeholder="rbi.org.in, sec.gov"
                />
              </label>
              <label className="field">
                Never use
                <input
                  value={block}
                  onChange={(e) => setBlock(e.target.value)}
                  placeholder="forbes.com/sites, medium.com"
                />
              </label>
            </div>
          </details>
          <label className="clarify-toggle">
            <input
              type="checkbox"
              checked={clarify}
              onChange={(e) => setClarify(e.target.checked)}
            />
            <MessageCircleQuestion size={16} />
            <span>
              <b>Ask me questions before researching</b>
              Octo reads your brief and files, explains what it understood, and
              asks what you need so the research fits your goal.
            </span>
          </label>
          <div className="notice">
            <ShieldCheck size={17} />
            <p>
              {mode === "demo"
                ? "Demo mode produces clearly labelled illustrative output. It does not research your topic or process attachments."
                : provider === "google"
                  ? "Google uses web search, a hosted sandbox, and saved interaction context. Limits default to the maximum; your Google project's own free-tier quotas still apply. If any limit stops the research, the partial report is saved and you can continue it."
                  : "OpenAI uses web search, specialist agents, and a hosted sandbox. Limits request cancellation; they are not exact dollar caps."}
            </p>
          </div>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
        </div>
        <footer className="modal-footer">
          <button className="quiet" type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="primary" disabled={submitting || uploading}>
            {submitting ? <Arc size={16} /> : <ArrowRight size={16} />}
            {clarify
              ? "Continue"
              : `Start ${mode === "demo" ? "demo" : "research"}`}
          </button>
        </footer>
      </form>
    </Modal>
  );
}

/** OpenAI is billed per use; it stays grayed out until someone enters the access word. */
function OpenAIGate({
  access,
  unlocked,
  onUnlock,
  onLock,
}: {
  access: string;
  unlocked: boolean;
  onUnlock: () => void;
  onLock: () => void;
}) {
  const [word, setWord] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (unlocked)
    return (
      <div className="openai-gate unlocked">
        <LockOpen size={16} />
        <p>
          <b>OpenAI unlocked for this browser tab.</b> Live OpenAI runs are
          billed to the project’s API credit.
        </p>
        <button type="button" className="text-link" onClick={onLock}>
          Lock again
        </button>
      </div>
    );
  async function unlock() {
    setBusy(true);
    setError("");
    try {
      const { token } = await api<{ token: string }>("/openai/unlock", {
        method: "POST",
        body: JSON.stringify({ word }),
      });
      openaiUnlock.set(token);
      setWord("");
      onUnlock();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="openai-gate">
      <Lock size={16} />
      <div>
        <p>
          <b>OpenAI Agents API is locked.</b> OpenAI is billed for every live
          run, so it is reserved for approved use. Google Gemini runs on a
          free-tier key and is used by default.
        </p>
        {access === "word" ? (
          <>
            <div className="openai-gate-form">
              <input
                type="password"
                autoComplete="off"
                aria-label="OpenAI access word"
                placeholder="Access word"
                value={word}
                onChange={(e) => setWord(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (word.trim()) void unlock();
                  }
                }}
              />
              <button
                type="button"
                className="secondary"
                disabled={busy || !word.trim()}
                onClick={() => void unlock()}
              >
                {busy ? <Arc size={14} /> : <LockOpen size={14} />}
                Unlock OpenAI
              </button>
            </div>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
          </>
        ) : (
          <p className="muted">
            No access word is configured on this server, so OpenAI cannot be
            unlocked here.
          </p>
        )}
      </div>
    </div>
  );
}

function Connections({
  config,
  onSettings,
}: {
  config?: Configuration;
  onSettings: () => void;
}) {
  return (
    <main className="content">
      <div className="page-heading">
        <div>
          <h1>Connections</h1>
          <p>
            Your research providers and CRM. Keys and credentials stay on your
            server.
          </p>
        </div>
      </div>
      <div className="connection-grid">
        {(config?.providers ?? []).map((profile) => (
          <article className="connection-card" key={profile.id}>
            <Command size={30} />
            <h2>{profile.name}</h2>
            <p>
              {profile.id === "google"
                ? "Web research, hosted file processing, and saved context through Gemini Interactions. Free-tier project quotas apply."
                : "Durable research sessions, web search, managed specialists, and hosted file processing."}
            </p>
            <span className="connection-state">
              {profile.ready
                ? "Key configured  -  access verified by live requests"
                : "Not configured"}
            </span>
            <button className="secondary" onClick={onSettings}>
              View setup
              <ArrowUpRight size={16} />
            </button>
          </article>
        ))}
        <article className="connection-card">
          <Network size={30} />
          <h2>Your CRM, through MCP</h2>
          <p>
            Export reviewed company records through a remote MCP server with an
            explicit tool allowlist.
          </p>
          <span className="connection-state">
            {config?.crmReady
              ? "Endpoint configured · awaiting a live test"
              : "Not configured"}
          </span>
          <p className="code-hint">
            Set <code>CRM_MCP_URL</code>, <code>CRM_MCP_TOKEN</code> and{" "}
            <code>CRM_MCP_ALLOWED_TOOLS</code> in your server’s .env file.
          </p>
          <a
            className="text-link"
            target="_blank"
            rel="noreferrer"
            href="https://developers.openai.com/api/docs/guides/agents-api/tools/mcp"
          >
            MCP connection guide
            <ExternalLink size={15} />
          </a>
        </article>
      </div>
      <div className="notice connection-note">
        <ShieldCheck size={20} />
        <p>
          Research sessions cannot access CRM tools. An export starts a separate
          session only after you review and approve the results. No outreach is
          sent.
        </p>
      </div>
      <UsageLimits />
    </main>
  );
}

function RunDetail({
  run,
  config,
  onBack,
  onChange,
  onError,
  onDelete,
}: {
  run: Run;
  config?: Configuration;
  onBack: () => void;
  onChange: (run: Run) => void;
  onError: (error: string) => void;
  onDelete: (run: Run) => void;
}) {
  const [tab, setTab] = useState("report");
  const [highlight, setHighlight] = useState<string>();
  // Checked claims placed on the report lines they came from.
  const placement = useMemo(
    () =>
      marksApply(run)
        ? placeClaims(run.report, run.evidence!.claims)
        : undefined,
    [run.report, run.evidence],
  );
  const placedGroups = useMemo(
    () =>
      placement
        ? [...placement.byLine.entries()]
            .sort(([a], [b]) => a - b)
            .map(([, list]) => list)
        : [],
    [placement],
  );
  const placedInOrder = useMemo(() => placedGroups.flat(), [placedGroups]);
  const openClaim = (id: string) => {
    setHighlight(id);
    setTab("evidence");
    setTimeout(
      () =>
        document
          .getElementById(`claim-${id}`)
          ?.scrollIntoView({ block: "center" }),
      50,
    );
  };
  const [activeClaim, setActiveClaim] = useState<string>();
  const reportBody = useRef<HTMLDivElement>(null);
  useClaimHighlights(reportBody, placedInOrder, run.report);
  const marksFor = (node: unknown) => {
    const lines = placement && blockLines(node);
    if (!lines) return null;
    const placed = [];
    for (let line = lines[0]; line <= lines[1]; line++)
      placed.push(...(placement.byLine.get(line) ?? []));
    return placed.length ? (
      <ClaimMarks
        placed={placed}
        active={activeClaim}
        onActive={setActiveClaim}
        onOpen={openClaim}
      />
    ) : null;
  };
  const [continueNote, setContinueNote] = useState("");
  const team = teamFor(run);
  const [notes, setNotes] = useState(run.notes);
  const [noteDirty, setNoteDirty] = useState(false);
  const [saved, setSaved] = useState(false);
  const [followup, setFollowup] = useState("");
  const [busy, setBusy] = useState(false);
  const [crm, setCrm] = useState(false);
  const [approved, setApproved] = useState(false);
  const [schedule, setSchedule] = useState(false);
  const [hours, setHours] = useState(run.intervalHours);
  const [checks, setChecks] = useState(run.remainingChecks);
  useEffect(() => {
    setNotes(run.notes);
    setNoteDirty(false);
    setTab("report");
    setSaved(false);
    setFollowup("");
  }, [run.id]);
  async function action(path: string, body: unknown = {}) {
    setBusy(true);
    try {
      onChange(
        await api<Run>(`/runs/${run.id}/${path}`, {
          method: "POST",
          body: JSON.stringify(body),
        }),
      );
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function saveNotes() {
    setBusy(true);
    try {
      await api(`/runs/${run.id}/notes`, {
        method: "PATCH",
        body: JSON.stringify({ notes }),
      });
      setNoteDirty(false);
      setSaved(true);
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function exportFile(format: string) {
    try {
      await download(
        `/runs/${run.id}/export?format=${format}`,
        `${run.title.replace(/[^a-zA-Z0-9-]+/g, "-").replace(/^-|-$/g, "")}.${format}`,
      );
    } catch (e) {
      onError((e as Error).message);
    }
  }
  const Icon = icons[run.workflow];
  return (
    <main className="content detail">
      <button className="back-button" onClick={onBack}>
        <ChevronLeft size={15} />
        All research
      </button>
      <div className="detail-heading">
        <div>
          <div className="detail-kicker">
            <Icon size={15} />
            {workflowLabels[run.workflow]}
            <span>·</span>
            {run.mode === "demo" ? "Demo research" : "Live research"}
          </div>
          <h1>{run.title}</h1>
          <div className="detail-meta">
            <Status run={run} />
            <span>Updated {date(run.updatedAt)}</span>
            {run.tokenUsage !== undefined && (
              <span>{run.tokenUsage.toLocaleString()} tokens reported</span>
            )}
            {run.priorResearch?.length ? (
              <span className="builds-on">
                <History size={13} />
                Builds on{" "}
                {run.priorResearch.map((p) => `“${p.title}”`).join(", ")}
              </span>
            ) : null}
          </div>
        </div>
        <div className="detail-actions">
          {isActive(run) ? (
            <button
              className="secondary"
              onClick={() => void action("cancel")}
              disabled={busy || run.cancelRequested}
            >
              <Square size={14} />
              Stop research
            </button>
          ) : run.workflow === "monitor" ? (
            <button className="secondary" onClick={() => setSchedule(true)}>
              <Clock3 size={15} />
              Schedule
            </button>
          ) : null}
          {deletable(run) && (
            <button
              className="secondary icon-only"
              aria-label="Delete research"
              title="Delete research"
              onClick={() => onDelete(run)}
            >
              <Trash2 size={15} />
            </button>
          )}
          {(run.report.trim() || run.artifacts.length > 0) && (
            <DownloadMenu
              run={run}
              onDownload={(format) => void exportFile(format)}
              onArtifact={(artifactId, name) =>
                void download(
                  `/runs/${run.id}/artifacts/${artifactId}`,
                  name,
                ).catch((e) => onError(e.message))
              }
            />
          )}
        </div>
      </div>
      {run.report.trim() && run.purpose !== "crm" && (
        <TrustStrip run={run} onOpen={setTab} />
      )}
      {run.mode === "demo" && (
        <div className="demo-banner">
          <span>DEMO</span>This run is illustrative. No live research or API
          calls were made.
        </div>
      )}
      {run.error && (
        <div className="notice error-notice">
          <AlertCircle size={18} />
          <p>{run.error}</p>
        </div>
      )}
      {run.syncError && (
        <div className="notice error-notice">
          <RefreshCw size={18} />
          <p>
            Progress sync interrupted: {run.syncError}. The saved session will
            be checked again; no duplicate session is created.
          </p>
        </div>
      )}
      {run.status === "partial" && (
        <div className="partial-banner">
          <div>
            <b>Partial report saved</b>
            <p>
              Research stopped because{" "}
              {run.reportParts?.at(-1)?.reason ?? "a limit was reached"}. The
              unfinished report below is kept. Continue to complete it; the
              agent merges both parts into one full report.
            </p>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void action("continue", {
                note: continueNote.trim() || undefined,
              }).then(() => setContinueNote(""));
            }}
          >
            <input
              aria-label="Add guidance for the continuation"
              placeholder="Optional: anything to focus on next…"
              value={continueNote}
              onChange={(e) => setContinueNote(e.target.value)}
            />
            <button className="primary" disabled={busy}>
              <RefreshCw size={15} />
              Continue research
            </button>
          </form>
        </div>
      )}
      {run.nextCheckAt && (
        <div className="schedule-banner">
          <Radio size={16} />
          Next check {date(run.nextCheckAt)} · {run.remainingChecks} checks
          remaining
          <button onClick={() => void action("cancel")}>Stop schedule</button>
        </div>
      )}
      <div className="detail-layout">
        <section className="report-panel">
          {run.status === "awaiting_input" ? (
            <ClarifyPanel
              run={run}
              busy={busy}
              onSubmit={(submission) => void action("answers", submission)}
              onCancel={() => void action("cancel")}
            />
          ) : (
            <>
              <div
                className="report-tabs"
                role="tablist"
                aria-label="Research output"
                ref={scrollHint}
              >
                {[
                  ["report", "Report", FileText],
                  ...(run.purpose === "crm"
                    ? []
                    : [
                        [
                          "evidence",
                          run.evidence?.status === "done" &&
                          run.evidence.score !== undefined
                            ? `Evidence · ${run.evidence.score}`
                            : "Evidence",
                          ShieldCheck,
                        ],
                        ["ask", "Ask", MessageCircleQuestion],
                        [
                          "voices",
                          run.community?.status === "done" &&
                          run.community.items.length
                            ? `Voices (${run.community.items.length})`
                            : "Voices",
                          Users,
                        ],
                        [
                          "versions",
                          run.versions?.length
                            ? `Versions (${run.versions.length + 1})`
                            : "Versions",
                          History,
                        ],
                      ]),
                  ["sources", `Sources (${run.sources.length})`, Link2],
                  ...(run.workflow === "sales"
                    ? [
                        [
                          "companies",
                          `Companies (${run.leads.length})`,
                          Building2,
                        ],
                      ]
                    : []),
                  ["notes", "Notes", BookOpen],
                  ["files", "Files", FolderOpen],
                ].map(([key, label, Glyph]) => {
                  const G = Glyph as typeof FileText;
                  return (
                    <button
                      role="tab"
                      aria-selected={tab === key}
                      className={tab === key ? "active" : ""}
                      data-accent={
                        ["evidence", "voices", "versions"].includes(
                          key as string,
                        )
                          ? (key as string)
                          : undefined
                      }
                      key={key as string}
                      onClick={(e) => {
                        setTab(key as string);
                        e.currentTarget.scrollIntoView({
                          block: "nearest",
                          inline: "nearest",
                          behavior: "smooth",
                        });
                      }}
                    >
                      <G size={15} />
                      {label as string}
                    </button>
                  );
                })}
              </div>
              <div className="report-content" role="tabpanel">
                {tab === "report" &&
                  (run.report ? (
                    <>
                      <div className="report-toolbar">
                        <span>
                          {run.purpose === "crm"
                            ? "CRM EXPORT RESULTS"
                            : "RESEARCH BRIEFING"}
                        </span>
                        <span className="toolbar-actions">
                          {run.status === "completed" &&
                            run.purpose !== "crm" &&
                            (run.mode === "demo" || run.sessionId) && (
                              <button
                                disabled={busy}
                                title="Search for the strongest evidence against this report and revise it"
                                onClick={() => void action("challenge")}
                              >
                                Challenge this report
                                <ShieldCheck size={14} />
                              </button>
                            )}
                          <button onClick={() => void exportFile("json")}>
                            Export JSON
                            <Download size={14} />
                          </button>
                        </span>
                      </div>
                      <div
                        className={`report-body ${placedInOrder.length ? "with-notes" : ""}`}
                        ref={reportBody}
                      >
                        <div className="markdown">
                          <ReactMarkdown
                            remarkPlugins={[remarkGfm]}
                            components={{
                              a: ({ href, children }) => (
                                <a href={href} target="_blank" rel="noreferrer">
                                  {children}
                                </a>
                              ),
                              p: ({ node, children }) => (
                                <p>
                                  {children}
                                  {marksFor(node)}
                                </p>
                              ),
                              li: ({ node, children }) => (
                                <li>
                                  {children}
                                  {hasParagraph(node) ? null : marksFor(node)}
                                </li>
                              ),
                              // A table row is one line: marks go in its last cell only.
                              td: ({ node, children }) => (
                                <td>
                                  {children}
                                  {node?.position?.end.offset !== undefined &&
                                  endsRow(run.report, node.position.end.offset)
                                    ? marksFor(node)
                                    : null}
                                </td>
                              ),
                            }}
                          >
                            {run.report}
                          </ReactMarkdown>
                        </div>
                        {placedInOrder.length > 0 && (
                          <ClaimNotes
                            groups={placedGroups}
                            unplaced={placement?.unplaced.length ?? 0}
                            active={activeClaim}
                            onActive={setActiveClaim}
                            onOpen={openClaim}
                            onOpenEvidence={() => setTab("evidence")}
                          />
                        )}
                      </div>
                    </>
                  ) : (
                    <div
                      className={`working-state ${isActive(run) ? "live" : ""}`}
                    >
                      {isActive(run) ? (
                        <div className="working-scan">
                          <AsciiField />
                          <Mascot
                            profile={director}
                            size={64}
                            state={run.cancelRequested ? "default" : "working"}
                          />
                        </div>
                      ) : (
                        <AlertCircle size={32} />
                      )}
                      <h2>
                        {run.status === "planning"
                          ? "Reading your brief."
                          : isActive(run)
                            ? "Looking at the bigger picture."
                            : "No report available yet."}
                      </h2>
                      <p>
                        {run.status === "planning"
                          ? "Octo is reading your brief and files to explain what it understood and prepare a few questions. No research runs until you answer."
                          : isActive(run)
                            ? "Your research director is coordinating the work. Saved activity appears as the API makes it available."
                            : "Review the activity and error details. You can continue a saved session or start new research."}
                      </p>
                      <div className="brief-preview">
                        <span>YOUR BRIEF</span>
                        <p>{run.brief}</p>
                      </div>
                    </div>
                  ))}
                {tab === "evidence" && (
                  <EvidencePanel
                    run={run}
                    busy={busy}
                    highlight={highlight}
                    onRecheck={() => void action("evidence")}
                  />
                )}
                {tab === "ask" &&
                  (run.report.trim() ? (
                    <AskPanel
                      run={run}
                      onChange={onChange}
                      onError={onError}
                      onClaim={openClaim}
                      onResearchGap={(gap) => {
                        setFollowup(gap);
                        setTimeout(() => {
                          const input = document.getElementById("follow-up");
                          input?.scrollIntoView({ block: "center" });
                          input?.focus();
                        }, 50);
                      }}
                    />
                  ) : (
                    <p className="empty-note">
                      Questions can be asked once a report is ready.
                    </p>
                  ))}
                {tab === "voices" && (
                  <VoicesPanel
                    run={run}
                    busy={busy}
                    onGather={() => void action("community")}
                  />
                )}
                {tab === "versions" && (
                  <VersionsPanel
                    run={run}
                    busy={busy}
                    onRefresh={
                      run.status === "completed" &&
                      run.report.trim() &&
                      (run.mode === "demo" || run.sessionId)
                        ? (note) =>
                            void action("refresh", note.trim() ? { note } : {})
                        : undefined
                    }
                  />
                )}
                {tab === "sources" && (
                  <div className="source-list">
                    <h2>The evidence behind the report</h2>
                    <p className="muted">
                      {run.mode === "demo"
                        ? "Demo links illustrate the format and are not researched sources."
                        : "Source links extracted from the report and structured research output. Verify the cited claim against the original."}
                    </p>
                    {run.sources.length > 0 && <SourceMix run={run} />}
                    {run.sources.map((source, i) => (
                      <a
                        key={source.url + i}
                        className="source-row"
                        href={source.url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <span className="source-index">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <div>
                          <b>{source.title}</b>
                          <MiddleTruncate
                            text={displayUrl(source.url)}
                            tail={18}
                          />
                          <SourceTags
                            run={run}
                            url={source.url}
                            title={source.title}
                          />
                        </div>
                        {(() => {
                          const checked = run.evidence?.claims.filter(
                            (c) => c.sourceUrl === source.url,
                          );
                          if (!checked?.length) return null;
                          const worst =
                            checked.find((c) => c.status === "not_found") ??
                            checked.find((c) => c.status === "partial") ??
                            checked.find((c) => c.status === "unreachable") ??
                            checked[0];
                          return <ClaimBadge status={worst.status} />;
                        })()}
                        <ExternalLink size={16} />
                      </a>
                    ))}
                    {!run.sources.length && (
                      <div className="empty compact">
                        <Link2 size={28} />
                        <p>
                          {isActive(run)
                            ? "Sources will appear with the saved report."
                            : "No source links were returned for this report."}
                        </p>
                      </div>
                    )}
                  </div>
                )}
                {tab === "companies" && (
                  <>
                    <div className="companies-top">
                      <div>
                        <h2>Company shortlist</h2>
                        <p>
                          {run.leads.length} records · target {run.targetCount}
                        </p>
                      </div>
                      <button
                        className="secondary"
                        onClick={() => void exportFile("csv")}
                        disabled={!run.leads.length}
                      >
                        <Download size={15} />
                        CSV
                      </button>
                    </div>
                    {run.leads.length > 0 && (
                      <div className="evidence-panel">
                        <div>
                          <h3>Evidence coverage</h3>
                          <p>
                            Share of the {run.leads.length} saved records
                            carrying each kind of evidence. Low coverage means
                            verify before outreach.
                          </p>
                          <div className="fit-bars">
                            {(
                              ["high", "medium", "low", "unknown"] as const
                            ).map((fit) => {
                              const n = run.leads.filter(
                                (l) => l.fit === fit,
                              ).length;
                              return (
                                <div key={fit}>
                                  <span>
                                    {fit[0].toUpperCase() + fit.slice(1)} fit
                                  </span>
                                  <i>
                                    <em
                                      className={`fit-bar ${fit}`}
                                      style={{
                                        width: `${(n / run.leads.length) * 100}%`,
                                      }}
                                    />
                                  </i>
                                  <b>{n}</b>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                        <Suspense fallback={<div className="evidence-radar" />}>
                          <EvidenceRadar leads={run.leads} />
                        </Suspense>
                      </div>
                    )}
                    <div className="lead-list">
                      {run.leads.map((lead, i) => (
                        <article className="lead-card" key={lead.company + i}>
                          <div>
                            <a
                              href={lead.website}
                              target="_blank"
                              rel="noreferrer"
                            >
                              <h3>
                                {lead.company}
                                <ArrowUpRight size={15} />
                              </h3>
                            </a>
                            <span className={`fit ${lead.fit}`}>
                              {lead.fit} fit
                            </span>
                          </div>
                          <p className="muted">
                            {lead.industry} · {lead.size}
                          </p>
                          <dl>
                            <dt>Fit evidence</dt>
                            <dd>{lead.evidence}</dd>
                            <dt>Potential need · hypothesis</dt>
                            <dd>{lead.needs}</dd>
                            <dt>Decision maker</dt>
                            <dd>{lead.decisionMaker}</dd>
                          </dl>
                          <div className="lead-sources">
                            {lead.sources.map((s, j) => (
                              <a
                                key={j}
                                href={s.url}
                                target="_blank"
                                rel="noreferrer"
                              >
                                <Link2 size={12} />
                                {s.title}
                              </a>
                            ))}
                          </div>
                        </article>
                      ))}
                    </div>
                    {!run.leads.length && (
                      <div className="empty compact">
                        <Building2 size={28} />
                        <p>
                          No structured company records yet. A partial report
                          may still be available.
                        </p>
                      </div>
                    )}
                    {run.leads.length > 0 && (
                      <div className="crm-footer">
                        <div>
                          <h3>Ready for your CRM?</h3>
                          <p>
                            Review every company and its evidence before
                            exporting.
                          </p>
                        </div>
                        <button
                          className="primary"
                          disabled={
                            run.mode === "demo" ||
                            !config?.crmReady ||
                            run.status !== "completed"
                          }
                          onClick={() => {
                            setApproved(false);
                            setCrm(true);
                          }}
                        >
                          Review export
                          <ArrowRight size={15} />
                        </button>
                        {(!config?.crmReady || run.mode === "demo") && (
                          <small>
                            {run.mode === "demo"
                              ? "Demo companies cannot be sent to your CRM."
                              : "Configure a CRM MCP in Connections to enable export."}
                          </small>
                        )}
                      </div>
                    )}
                  </>
                )}
                {tab === "notes" && (
                  <div className="notes-view">
                    <h2>Your research notes</h2>
                    <p className="muted">
                      Personal notes are saved locally. Include them in a
                      follow-up message if you want the agent to use them.
                    </p>
                    <textarea
                      aria-label="Research notes"
                      rows={14}
                      value={notes}
                      onChange={(e) => {
                        setNotes(e.target.value);
                        setNoteDirty(true);
                        setSaved(false);
                      }}
                      placeholder="Questions, interpretations, and things to follow up on…"
                    />
                    <div>
                      <span>
                        {noteDirty
                          ? "Unsaved changes"
                          : saved
                            ? "Notes saved"
                            : "Saved locally"}
                      </span>
                      <button
                        className="primary"
                        disabled={busy || !noteDirty}
                        onClick={() => void saveNotes()}
                      >
                        <Check size={15} />
                        Save notes
                      </button>
                    </div>
                  </div>
                )}
                {tab === "files" && (
                  <div className="files-view">
                    <h2>Files & artifacts</h2>
                    <p className="muted">
                      Outputs are collected after research completes. Google
                      files are cached locally so later follow-ups cannot
                      overwrite the saved copies.
                    </p>
                    {run.attachments.map((f) => (
                      <div className="file-row" key={f.id}>
                        <FileText size={18} />
                        <div>
                          <b>{f.name}</b>
                          <span>Input · {(f.size / 1024).toFixed(1)} KB</span>
                        </div>
                      </div>
                    ))}
                    {run.artifacts.map((f) => (
                      <div className="file-row" key={f.id}>
                        <FileText size={18} />
                        <div>
                          <b>{f.path.split("/").at(-1)}</b>
                          <MiddleTruncate text={f.path} tail={20} />
                          <span>
                            {run.provider === "google"
                              ? "Cached Google output"
                              : "Published output"}
                          </span>
                        </div>
                        <button
                          className="icon-button"
                          aria-label={`Download ${f.path}`}
                          onClick={() =>
                            void download(
                              `/runs/${run.id}/artifacts/${f.id}`,
                              f.path.split("/").at(-1) ?? "artifact",
                            ).catch((e) => onError(e.message))
                          }
                        >
                          <Download size={17} />
                        </button>
                      </div>
                    ))}
                    {!run.attachments.length && !run.artifacts.length && (
                      <div className="empty compact">
                        <FolderOpen size={30} />
                        <p>No attached files or published artifacts.</p>
                      </div>
                    )}
                    <button
                      className="secondary"
                      disabled={!run.report}
                      onClick={() => void exportFile("json")}
                    >
                      <Download size={15} />
                      Download research JSON
                    </button>
                  </div>
                )}
              </div>
              {(!isActive(run) && run.sessionId !== undefined) ||
              (!isActive(run) && run.mode === "demo") ? (
                <form
                  className="followup"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (followup.trim())
                      void action("followup", { message: followup }).then(() =>
                        setFollowup(""),
                      );
                  }}
                >
                  <label htmlFor="follow-up">Keep the research going</label>
                  <div>
                    <input
                      id="follow-up"
                      required
                      minLength={5}
                      maxLength={20000}
                      value={followup}
                      onChange={(e) => setFollowup(e.target.value)}
                      placeholder="Ask a follow-up using this session’s saved context…"
                    />
                    <button
                      className="primary"
                      disabled={
                        busy ||
                        followup.trim().length < 5 ||
                        run.purpose === "crm"
                      }
                      aria-label="Send follow-up"
                    >
                      <ArrowRight size={18} />
                    </button>
                  </div>
                </form>
              ) : null}
            </>
          )}
        </section>
        <aside className="activity-panel">
          <div className="activity-heading">
            <h2>Research activity</h2>
            {isActive(run) && (
              <span className="activity-live">
                <span />
                Working
              </span>
            )}
          </div>
          <div className="director-card">
            <span className="director-icon mascot-frame">
              <Mascot
                profile={run.purpose === "crm" ? crmProfile : director}
                size={36}
                state={directorState(run)}
                interactive
              />
            </span>
            <div>
              <b>Research director</b>
              <span>
                {isActive(run)
                  ? "Coordinating the research"
                  : run.status === "completed"
                    ? "Research saved"
                    : "Session overview"}
              </span>
            </div>
          </div>
          {run.agents.length > 0 ? (
            <div className="agent-list">
              <div className="small-label">
                {run.mode === "demo" ? "DEMO SPECIALISTS" : "SPECIALIST AGENTS"}
              </div>
              {run.agents.map((a) => {
                const profile = profileFor(a, run);
                return (
                  <div key={a.id}>
                    <Mascot
                      profile={profile}
                      size={24}
                      state={agentState(a.status)}
                      paused={a.status === "completed"}
                    />
                    <span>{a.name}</span>
                    {a.status === "completed" ? (
                      <Check size={13} />
                    ) : a.status === "in_progress" || a.status === "running" ? (
                      <Arc size={13} />
                    ) : (
                      <span className="muted agent-status">
                        {a.status.replaceAll("_", " ")}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ) : run.purpose !== "crm" ? (
            <div className="agent-list planned">
              <div className="small-label">
                {run.provider === "google"
                  ? "RESEARCH PASSES"
                  : "RESEARCH PLAN"}
              </div>
              {team?.map((profile) => (
                <div key={profile.id}>
                  <Mascot profile={profile} size={24} paused label="" />
                  <span>{profile.name}</span>
                </div>
              ))}
              <p className="planned-note">
                {!team
                  ? "Specialists are chosen from your brief. Their areas appear here once Octo has read it."
                  : run.provider === "google"
                    ? "One pass per agreed area inside one Antigravity session. Google does not report separate specialist activity."
                    : "Specialists appear here with live status when the API reports them."}
              </p>
            </div>
          ) : null}
          <div className="activity-feed">
            <div className="small-label">SAVED ACTIVITY</div>
            {run.activities
              .slice()
              .reverse()
              .slice(0, 30)
              .map((activity) => (
                <div className="activity-item" key={activity.id}>
                  {authorOf(activity.label, run) ? (
                    <span className="timeline-author">
                      <Mascot
                        profile={authorOf(activity.label, run)!}
                        size={18}
                        paused
                        label=""
                      />
                    </span>
                  ) : (
                    <span className="timeline-dot" />
                  )}
                  <div>
                    <div>
                      <b>{activity.label}</b>
                      <time>
                        {new Date(activity.at).toLocaleTimeString("en-IN", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </time>
                    </div>
                    <p>{activity.text}</p>
                  </div>
                </div>
              ))}
          </div>
          <div className="session-info">
            <div>
              <Clock3 size={14} />
              {run.provider === "google"
                ? "Google Antigravity"
                : "OpenAI Agents API"}
            </div>
            <div>
              <Clock3 size={14} />
              {run.depth ? `${depthLabels[run.depth]} · ` : ""}
              {run.maxMinutes} minute limit
            </div>
            <div>
              <SlidersHorizontal size={14} />
              {run.maxTokens.toLocaleString()} token limit
            </div>
            {run.sessionId && (
              <p>
                Session <code>{run.sessionId}</code>
              </p>
            )}
            <small>
              {run.mode === "demo"
                ? "Demo · no API usage"
                : "Usage is best effort, not a final bill."}
            </small>
          </div>
        </aside>
      </div>
      {crm && (
        <Modal title="Review CRM export" onClose={() => setCrm(false)}>
          <div className="modal-body">
            <p>
              Export {run.leads.length} company records to your configured CRM
              MCP. The agent will match records by website, update existing
              companies, and report the outcome in a separate export session.
            </p>
            <div className="export-preview">
              {run.leads.map((l) => (
                <div key={l.website}>
                  <b>{l.company}</b>
                  <span>{l.website}</span>
                </div>
              ))}
            </div>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={approved}
                onChange={(e) => setApproved(e.target.checked)}
              />
              I have reviewed these records and approve exporting them to my
              CRM.
            </label>
          </div>
          <footer className="modal-footer">
            <button className="quiet" onClick={() => setCrm(false)}>
              Cancel
            </button>
            <SlideConfirm
              key={String(approved)}
              label="Slide to export approved records"
              disabled={!approved || busy}
              onConfirm={() =>
                void action("crm", { approved: true }).then(() => setCrm(false))
              }
            />
          </footer>
        </Modal>
      )}
      {schedule && (
        <Modal title="Research schedule" onClose={() => setSchedule(false)}>
          <div className="modal-body">
            <p>
              Continue the same research session at a regular interval. The
              server must stay online. Each live check can incur model, tool,
              and sandbox costs.
            </p>
            <label className="field">
              Hours between checks
              <input
                type="number"
                min={1}
                max={168}
                value={hours}
                onChange={(e) => setHours(Number(e.target.value))}
              />
            </label>
            <label className="field">
              Remaining checks
              <input
                type="number"
                min={0}
                max={30}
                value={checks}
                onChange={(e) => setChecks(Number(e.target.value))}
              />
            </label>
          </div>
          <footer className="modal-footer">
            <button
              className="primary"
              disabled={busy}
              onClick={() =>
                void action("schedule", {
                  intervalHours: hours,
                  remainingChecks: checks,
                }).then(() => setSchedule(false))
              }
            >
              Save schedule
              <Check size={15} />
            </button>
          </footer>
        </Modal>
      )}
    </main>
  );
}

const kindOrder: SourceKind[] = [
  "government",
  "academic",
  "news",
  "reference",
  "company",
  "forum",
  "blog",
  "other",
];
const kindOf = (run: Run, url: string, title?: string) =>
  run.sourceInfo?.[url]?.kind ?? classifySource(url, title);

/** How the report's sources split by kind, and how many are blocked or old. */
function SourceMix({ run }: { run: Run }) {
  const counts = new Map<SourceKind, number>();
  for (const s of run.sources)
    counts.set(
      kindOf(run, s.url, s.title),
      (counts.get(kindOf(run, s.url, s.title)) ?? 0) + 1,
    );
  const total = run.sources.length;
  const fresh = run.sourcePolicy?.freshMonths ?? 24;
  const dated = run.sources.filter((s) => run.sourceInfo?.[s.url]?.published);
  const old = dated.filter(
    (s) => monthsOld(run.sourceInfo![s.url].published!) > fresh,
  ).length;
  const weak = (counts.get("blog") ?? 0) + (counts.get("forum") ?? 0);
  const blocked = run.sources.filter(
    (s) => run.sourceInfo?.[s.url]?.blocked,
  ).length;
  return (
    <div className="source-mix">
      <div className="mix-bar" role="img" aria-label="Sources by kind">
        {kindOrder
          .filter((k) => counts.get(k))
          .map((k) => (
            <span
              key={k}
              className={`mix-${k}`}
              style={{ width: `${((counts.get(k) ?? 0) / total) * 100}%` }}
              title={`${sourceKindLabels[k]}: ${counts.get(k)}`}
            />
          ))}
      </div>
      <div className="mix-legend">
        {kindOrder
          .filter((k) => counts.get(k))
          .map((k) => (
            <span key={k}>
              <i className={`mix-${k}`} />
              {sourceKindLabels[k]} {counts.get(k)}
            </span>
          ))}
      </div>
      <p className="muted small">
        {weak
          ? `${weak} of ${total} sources are blogs, review sites or forums; check that key claims also rest on primary sources. `
          : "No blogs, review sites or forums among the sources. "}
        {dated.length
          ? `${dated.length} pages give a date${old ? `; ${old} are older than ${fresh} months` : ""}. `
          : run.evidence?.status === "done"
            ? "No publication dates were found on the checked pages. "
            : "Dates appear after the evidence check reads the pages. "}
        {blocked ? `${blocked} cite domains you blocked.` : ""}
        {run.sourcePolicy?.prefer === "primary"
          ? " Source policy: primary sources first."
          : run.sourcePolicy?.prefer === "academic"
            ? " Source policy: research first."
            : ""}
      </p>
    </div>
  );
}

function SourceTags({
  run,
  url,
  title,
}: {
  run: Run;
  url: string;
  title?: string;
}) {
  const info = run.sourceInfo?.[url];
  const kind = kindOf(run, url, title);
  const fresh = run.sourcePolicy?.freshMonths ?? 24;
  const age = info?.published ? monthsOld(info.published) : undefined;
  return (
    <span className="source-tags">
      <span className={`kind-tag mix-${kind}`}>{sourceKindLabels[kind]}</span>
      {info?.published && (
        <span className={`date-tag ${age! > fresh ? "old" : ""}`}>
          {info.published}
          {age! > fresh ? ` · over ${Math.floor(age! / 12) || 1} yr old` : ""}
        </span>
      )}
      {info?.blocked && (
        <span className="kind-tag blocked">Blocked domain</span>
      )}
      {info?.trusted && <span className="kind-tag trusted">Trusted</span>}
    </span>
  );
}

/** The report's trust story at a glance: evidence, sources, voices and versions. */
const ledgerOrder: ClaimStatus[] = [
  "supported",
  "partial",
  "unreachable",
  "not_found",
  "uncited",
];
const statusCount = (claims: { status: ClaimStatus }[], status: ClaimStatus) =>
  claims.filter((c) => c.status === status).length;

function TrustStrip({
  run,
  onOpen,
}: {
  run: Run;
  onOpen: (tab: string) => void;
}) {
  const e = run.evidence;
  const checking = e?.status === "pending" || e?.status === "running";
  const done = e?.status === "done";
  const supported = done
    ? e!.claims.filter((c) => c.status === "supported").length
    : 0;
  const flagged = done
    ? e!.claims.filter(
        (c) => c.status === "not_found" || c.status === "uncited",
      ).length
    : 0;
  const score = done ? e!.score : undefined;
  const tone =
    score === undefined
      ? "none"
      : score >= 75
        ? "good"
        : score >= 50
          ? "mid"
          : "low";
  const counts = new Map<SourceKind, number>();
  for (const s of run.sources) {
    const k = kindOf(run, s.url, s.title);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const primary =
    (counts.get("government") ?? 0) + (counts.get("academic") ?? 0);
  const weak = (counts.get("blog") ?? 0) + (counts.get("forum") ?? 0);
  const voices = run.community?.status === "done" ? run.community : undefined;
  const versions = (run.versions?.length ?? 0) + 1;
  return (
    <div className="trust-strip" aria-label="Report summary">
      <button
        type="button"
        className="trust-cell"
        onClick={() => onOpen("evidence")}
      >
        <div className="ledger">
          <span className="ledger-top">
            <span className="trust-label">Evidence</span>
            {done && score !== undefined && (
              <span className={`ledger-score ${tone}`}>
                {score}
                <small>/100</small>
              </span>
            )}
          </span>
          {/* Each segment is one status, sized by how many claims have it. */}
          <span
            className={`ledger-bar ${checking ? "checking" : ""}`}
            role="img"
            aria-label={
              done
                ? ledgerOrder
                    .map(
                      (s) =>
                        `${statusCount(e!.claims, s)} ${claimLabels[s].toLowerCase()}`,
                    )
                    .join(", ")
                : checking
                  ? "Checking citations"
                  : "Not checked"
            }
          >
            {done &&
              ledgerOrder.map((s) => {
                const n = statusCount(e!.claims, s);
                return n ? (
                  <i key={s} className={s} style={{ flexGrow: n }} />
                ) : null;
              })}
          </span>
          <span className="trust-sub">
            {checking
              ? "Opening the cited pages"
              : done
                ? `${supported} of ${e!.claims.length} backed by their source${flagged ? ` · ${flagged} to review` : ""}`
                : "Open Evidence to check citations"}
          </span>
        </div>
      </button>
      <button
        type="button"
        className="trust-cell"
        onClick={() => onOpen("sources")}
      >
        <div>
          <span className="trust-label">Sources</span>
          <span className="trust-value">{run.sources.length}</span>
          <span className="trust-sub">
            {primary} primary{weak ? ` · ${weak} blog or forum` : ""}
          </span>
          {run.sources.length > 0 && (
            <span className="mini-mix" aria-hidden="true">
              {kindOrder
                .filter((k) => counts.get(k))
                .map((k) => (
                  <i
                    key={k}
                    className={`mix-${k}`}
                    style={{
                      width: `${((counts.get(k) ?? 0) / run.sources.length) * 100}%`,
                    }}
                  />
                ))}
            </span>
          )}
        </div>
      </button>
      <button
        type="button"
        className="trust-cell"
        onClick={() => onOpen("voices")}
      >
        <div>
          <span className="trust-label">Real voices</span>
          <span className="trust-value">
            {voices ? voices.items.length : "–"}
          </span>
          <span className="trust-sub">
            {voices
              ? `posts in ${voices.themes.length} themes`
              : "Not gathered yet"}
          </span>
        </div>
      </button>
      <button
        type="button"
        className="trust-cell"
        onClick={() => onOpen("versions")}
      >
        <div>
          <span className="trust-label">Versions</span>
          <span className="trust-value">{versions}</span>
          <span className="trust-sub">Updated {date(run.updatedAt)}</span>
        </div>
      </button>
    </div>
  );
}
