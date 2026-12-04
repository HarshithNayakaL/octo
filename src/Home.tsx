import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ArrowRight, CircleAlert, Clock3, Mic, Sparkles } from "./icons";
import { depthLabels, depthLimits, depths, type Depth } from "../shared/depth";
import { isActive, statusLabel } from "./status";
import type { Configuration, Run, Workflow } from "../shared/types";

const minutesLabel = (n: number) =>
  n >= 60 && n % 60 === 0 ? `${n / 60}h` : `${n}m`;

/**
 * The home page's one job: ask the next question. Type or speak it, pick how
 * far Octo should go, then review the full form before anything runs.
 */
export function Composer({
  config,
  onCompose,
}: {
  config?: Configuration;
  onCompose: (brief: string, depth: Depth, workflow: Workflow) => void;
}) {
  const [brief, setBrief] = useState("");
  const [depth, setDepth] = useState<Depth>("quick");
  const provider = config?.defaultProvider ?? "google";
  const ready = brief.trim().length >= 15;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (ready) onCompose(brief.trim(), depth, "general");
  };
  return (
    <form className="composer" onSubmit={submit} aria-label="Start research">
      <h1 className="composer-title">What do you want to find out?</h1>
      <div className="composer-box">
        <textarea
          aria-label="Research question"
          rows={2}
          value={brief}
          onChange={(e) => setBrief(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && ready) {
              e.preventDefault();
              onCompose(brief.trim(), depth, "general");
            }
          }}
          placeholder="e.g. How do UPI and Pix compare for small merchants, with fees and adoption?"
        />
        <div className="composer-bar">
          <div className="depth-chips" role="radiogroup" aria-label="Depth">
            {depths.map((d) => (
              <button
                key={d}
                type="button"
                role="radio"
                aria-checked={depth === d}
                className={depth === d ? "on" : ""}
                onClick={() => setDepth(d)}
              >
                {depthLabels[d]}
                <span>{minutesLabel(depthLimits(provider, d).minutes)}</span>
              </button>
            ))}
          </div>
          <div className="composer-actions">
            <button
              type="button"
              className="composer-mic"
              aria-label="Ask by voice"
              onClick={() => window.dispatchEvent(new Event("octo:voice-open"))}
            >
              <Mic size={20} />
            </button>
            <button type="submit" className="primary" disabled={!ready}>
              Research
              <ArrowRight size={18} />
            </button>
          </div>
        </div>
      </div>
      <p className="composer-hint">
        {ready
          ? "You review the full form before anything runs. Custom time and token limits live there."
          : "Write at least a sentence, or tap the mic and say it."}
      </p>
    </form>
  );
}

const elapsed = (run: Run) =>
  run.startedAt
    ? Math.max(0, (Date.now() - Date.parse(run.startedAt)) / 60000)
    : 0;
const clock = (minutes: number) => {
  const m = Math.floor(minutes);
  const s = Math.floor((minutes - m) * 60);
  return `${m}:${String(s).padStart(2, "0")}`;
};

const LAST_SEEN = "octo-last-seen";

/** Runs waiting on the person, runs in progress, and what changed since the last visit. */
export function NeedsYou({
  runs,
  onOpen,
}: {
  runs: Run[];
  onOpen: (id: string) => void;
}) {
  const [, tick] = useState(0);
  // Read the previous visit once, then record this one.
  const lastSeen = useMemo(() => {
    try {
      return Number(localStorage.getItem(LAST_SEEN)) || 0;
    } catch {
      return 0;
    }
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(LAST_SEEN, String(Date.now()));
    } catch {
      /* storage unavailable */
    }
    const t = window.setInterval(() => tick((n) => n + 1), 1000);
    return () => window.clearInterval(t);
  }, []);
  const waiting = runs.filter(
    (r) => r.status === "awaiting_input" || r.status === "requires_action",
  );
  const running = runs.filter((r) => isActive(r) && !waiting.includes(r));
  const finished = lastSeen
    ? runs.filter(
        (r) =>
          ["completed", "partial", "failed"].includes(r.status) &&
          Date.parse(r.updatedAt) > lastSeen,
      )
    : [];
  if (!waiting.length && !running.length && !finished.length) return null;
  return (
    <section className="needs-you" aria-label="Needs you">
      <div className="section-head">
        <h2>
          {waiting.length
            ? "Needs you"
            : running.length
              ? "In progress"
              : "Since you last looked"}
        </h2>
        {(waiting.length > 0 || running.length > 0) && finished.length > 0 && (
          <span className="since">
            Since you last looked: {finished.length}{" "}
            {finished.length === 1 ? "run" : "runs"} finished
          </span>
        )}
      </div>
      <div className="needs-grid">
        {waiting.map((run) => (
          <button
            key={run.id}
            className="run-card waiting"
            onClick={() => onOpen(run.id)}
          >
            <span className="run-card-state">
              <CircleAlert size={18} />
              {run.status === "awaiting_input"
                ? `${run.plan?.questions.length ?? 0} questions to answer`
                : statusLabel(run)}
            </span>
            <b>{run.title}</b>
            <span className="run-card-foot">
              Review the plan and start
              <ArrowRight size={16} />
            </span>
          </button>
        ))}
        {running.map((run) => {
          const used = elapsed(run);
          const share = Math.min(1, used / Math.max(1, run.maxMinutes));
          return (
            <button
              key={run.id}
              className="run-card running"
              onClick={() => onOpen(run.id)}
            >
              <span className="run-card-state">
                <span className="live-dot" aria-hidden="true" />
                {statusLabel(run)}
                <span className="run-card-time">
                  <Clock3 size={16} />
                  {clock(used)} of {run.maxMinutes}m
                </span>
              </span>
              <b>{run.title}</b>
              <span className="run-meter" aria-hidden="true">
                <span style={{ width: `${share * 100}%` }} />
              </span>
              <span className="run-card-foot">
                {run.depth ? `${depthLabels[run.depth]} · ` : ""}
                {run.provider === "google" ? "Gemini" : "OpenAI"}
                {run.mode === "demo" ? " · demo" : ""}
              </span>
            </button>
          );
        })}
        {!waiting.length &&
          !running.length &&
          finished.slice(0, 4).map((run) => (
            <button
              key={run.id}
              className="run-card done"
              onClick={() => onOpen(run.id)}
            >
              <span className="run-card-state">
                <Sparkles size={18} />
                {statusLabel(run)}
              </span>
              <b>{run.title}</b>
              <span className="run-card-foot">
                {run.evidence?.status === "done"
                  ? `${run.evidence.claims.filter((c) => c.status === "supported").length} of ${run.evidence.claims.length} claims backed`
                  : "Open the report"}
                <ArrowRight size={16} />
              </span>
            </button>
          ))}
      </div>
    </section>
  );
}
