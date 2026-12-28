"use client";

import { useEffect, useMemo, useState } from "react";
import { decodeLine } from "@/protocol/decode";
import { runDeterministicSelfCheck, snapshotReport } from "@/protocol/loop";
import { computeMetrics } from "@/protocol/metrics";
import { runSieve } from "@/protocol/run";
import { synthesizeFromIr } from "@/protocol/synthesize";
import { validateSieve } from "@/protocol/validator";
import type { SelfCheckReport, SieveResult } from "@/protocol/types";
import { DemoIntro } from "@/components/DemoIntro";
import { highlightLine, lineClass } from "@/lib/highlight";
import { SCENARIOS, getScenario } from "@/scenarios";

type Stage = 1 | 2 | 3;

const PROSE_INJECT = "The filing says revenue was 4.21 billion dollars.";
const DANGLING_INJECT = "! $99 attr=rev val=1 c=0.5";

function normalizeIr(text: string): string {
  return text.endsWith("\n") ? text : `${text}\n`;
}

function collisionInject(ir: string): string {
  const fact = ir.split("\n").find((line) => line.startsWith("! "));
  if (!fact) return `${ir.trim()}\n- $1 attr=rev val=1 why=stale\n`;
  const tokens = fact.trim().split(/\s+/);
  const src = tokens[1] ?? "$1";
  const attr = tokens.find((t) => t.startsWith("attr="))?.slice(5) ?? "rev";
  const val = tokens.find((t) => t.startsWith("val="))?.slice(4) ?? "1";
  return `${ir.trim()}\n- ${src} attr=${attr} val=${val} why=stale\n`;
}

function SelfCheckPanel({ report }: { report: SelfCheckReport }) {
  return (
    <div className="selfcheck">
      <div className="selfcheck-head">
        <strong>Self-check</strong>
        <span className={`badge ${report.passed ? "ok" : "bad"}`}>
          {report.passed ? "pass" : "fail"} · attempts={report.attempts}
        </span>
      </div>
      <div className="selfcheck-axes">
        {report.checks.map((axis) => (
          <div key={axis.id} className={`axis ${axis.passed ? "ok" : "bad"}`}>
            <span>{axis.id.replace(/_/g, " ")}</span>
            <b>{axis.passed ? "pass" : "fail"}</b>
          </div>
        ))}
      </div>
      {report.repairedIssues.length > 0 && (
        <div className="selfcheck-list">
          <h3>Repaired</h3>
          {report.repairedIssues.slice(0, 6).map((item, idx) => (
            <div className="issue ok" key={`r-${idx}`}>
              {item.axis} {item.code} {item.message}
            </div>
          ))}
        </div>
      )}
      {report.remainingIssues.length > 0 && (
        <div className="selfcheck-list">
          <h3>Remaining</h3>
          {report.remainingIssues.slice(0, 8).map((item, idx) => (
            <div className="issue" key={`e-${idx}`}>
              L{item.line ?? 0} {item.code} {item.message}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function IrView({
  text,
  result,
}: {
  text: string;
  result: SieveResult;
}) {
  const doc = result.validation.document ?? result.document;
  return (
    <div className="ir">
      {text.split("\n").map((line, i) =>
        line.trim() ? (
          <span key={`${i}-${line}`} className={`ir-line ${lineClass(line)}`}>
            {highlightLine(line).map((tok, j) => (
              <span key={j} className={`tok-${tok.kind}`}>
                {tok.text}
              </span>
            ))}
            <span className="tip">{decodeLine(line, doc)}</span>
          </span>
        ) : (
          <span key={i} className="ir-line">
            {" "}
          </span>
        ),
      )}
    </div>
  );
}

function ParetoPlot({ result }: { result: SieveResult }) {
  const pts = result.metrics.pareto;
  const maxT = Math.max(...pts.map((p) => p.tokens), 1);
  const w = 560;
  const h = 260;
  const pad = 36;
  const x = (t: number) => pad + (t / maxT) * (w - pad * 2);
  const y = (s: number) => h - pad - s * (h - pad * 2);
  const colors: Record<string, string> = { raw: "#8fd4ea", prose: "#e6c15a", sieve: "#c6f25a" };
  const labelDy: Record<string, number> = { raw: 16, prose: -10, sieve: -12 };
  const labelDx: Record<string, number> = { raw: 10, prose: -78, sieve: 10 };

  return (
    <svg className="plot" viewBox={`0 0 ${w} ${h}`} role="img" aria-label="Pareto plot of tokens versus utility">
      <line x1={pad} y1={h - pad} x2={w - pad} y2={h - pad} stroke="#2a3226" />
      <line x1={pad} y1={pad} x2={pad} y2={h - pad} stroke="#2a3226" />
      <text x={w / 2} y={h - 8} fill="#9aa58c" fontSize="11" textAnchor="middle">
        tokens
      </text>
      <text x={14} y={h / 2} fill="#9aa58c" fontSize="11" transform={`rotate(-90 14 ${h / 2})`} textAnchor="middle">
        utility
      </text>
      {pts.map((p) => (
        <g key={p.id}>
          <circle cx={x(p.tokens)} cy={y(p.signal)} r={p.id === "sieve" ? 8 : 6} fill={colors[p.id]} />
          <text x={x(p.tokens) + (labelDx[p.id] ?? 10)} y={y(p.signal) + (labelDy[p.id] ?? -8)} fill="#e7eedc" fontSize="11">
            {p.label}
          </text>
        </g>
      ))}
    </svg>
  );
}

export function DemoApp() {
  const [scenarioId, setScenarioId] = useState(SCENARIOS[0].id);
  const scenario = getScenario(scenarioId);
  const base = useMemo(() => runSieve(scenario.input), [scenario]);
  const [irDraft, setIrDraft] = useState(base.ir);
  const [editing, setEditing] = useState(false);
  const [stage, setStage] = useState<Stage>(3);
  const [playing, setPlaying] = useState(false);
  const [byokOpen, setByokOpen] = useState(false);
  const [live, setLive] = useState<SieveResult>(base);
  const [byokError, setByokError] = useState("");
  const [busy, setBusy] = useState(false);

  const [cheapUrl, setCheapUrl] = useState("https://api.openai.com/v1");
  const [cheapKey, setCheapKey] = useState("");
  const [cheapModel, setCheapModel] = useState("gpt-4.1-mini");
  const [frontUrl, setFrontUrl] = useState("https://api.openai.com/v1");
  const [frontKey, setFrontKey] = useState("");
  const [frontModel, setFrontModel] = useState("gpt-4.1");
  const [repairReport, setRepairReport] = useState<SelfCheckReport | null>(null);
  const [showSelfCheck, setShowSelfCheck] = useState(true);

  useEffect(() => {
    setLive(base);
    setIrDraft(base.ir);
    setEditing(false);
    setStage(3);
    setRepairReport(null);
  }, [base]);

  useEffect(() => {
    if (!byokOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setByokOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [byokOpen]);

  useEffect(() => {
    const cheap = sessionStorage.getItem("sieve.cheap");
    const front = sessionStorage.getItem("sieve.front");
    try {
      if (cheap) {
        const j = JSON.parse(cheap) as { url: string; model: string };
        setCheapUrl(j.url);
        setCheapModel(j.model);
      }
      if (front) {
        const j = JSON.parse(front) as { url: string; model: string };
        setFrontUrl(j.url);
        setFrontModel(j.model);
      }
    } catch {
      /* ignore corrupt session prefs */
    }
  }, []);

  const validation = useMemo(() => validateSieve(normalizeIr(irDraft)), [irDraft]);
  const liveCheck = useMemo(() => snapshotReport(normalizeIr(irDraft)), [irDraft]);
  const shownCheck = repairReport ?? liveCheck;
  const draftSynthesis = useMemo(() => {
    if (validation.ok && validation.document) {
      return synthesizeFromIr(scenario.input.query, validation.document);
    }
    return null;
  }, [validation, scenario.input.query]);
  const liveMetrics = useMemo(() => {
    return computeMetrics({
      raw: live.rawContext,
      prose: live.proseSummary,
      ir: irDraft,
      document: validation.document,
      gold: scenario.input.gold,
      zeroProseScore: validation.zeroProseScore,
      selfCheck: shownCheck,
    });
  }, [irDraft, live, scenario, validation, shownCheck]);

  function play() {
    setPlaying(true);
    setStage(1);
    window.setTimeout(() => setStage(2), 700);
    window.setTimeout(() => {
      setStage(3);
      setPlaying(false);
    }, 1500);
  }

  function injectProse() {
    setEditing(true);
    setRepairReport(null);
    setIrDraft((prev) => `${prev.trim()}\n${PROSE_INJECT}\n`);
  }

  function injectDanglingRef() {
    setEditing(true);
    setRepairReport(null);
    setIrDraft((prev) => `${prev.trim()}\n${DANGLING_INJECT}\n`);
  }

  function injectCollision() {
    setEditing(true);
    setRepairReport(null);
    setIrDraft((prev) => collisionInject(prev));
  }

  function autoRepair() {
    const checked = runDeterministicSelfCheck(normalizeIr(irDraft), { repair: true });
    setIrDraft(checked.ir);
    setRepairReport(checked.report);
    setEditing(false);
  }

  async function runByok() {
    setBusy(true);
    setByokError("");
    sessionStorage.setItem("sieve.cheap", JSON.stringify({ url: cheapUrl, model: cheapModel }));
    sessionStorage.setItem("sieve.front", JSON.stringify({ url: frontUrl, model: frontModel }));
    try {
      const res = await fetch("/api/sieve", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          mode: "byok",
          query: scenario.input.query,
          qid: scenario.input.qid,
          asOf: scenario.input.asOf,
          sources: scenario.input.sources,
          cheap: { baseUrl: cheapUrl, apiKey: cheapKey, model: cheapModel },
          frontier: { baseUrl: frontUrl, apiKey: frontKey, model: frontModel },
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setByokError(json.error || "BYOK call failed");
        if (json.fallback) setLive(json.fallback as SieveResult);
        return;
      }
      setLive(json as SieveResult);
      setIrDraft((json as SieveResult).ir);
      setRepairReport((json as SieveResult).selfCheck ?? null);
      setByokOpen(false);
    } catch {
      setByokError("network_error");
    } finally {
      setBusy(false);
    }
  }

  const curl = `curl -s https://api.openai.com/v1/chat/completions \\
  -H "Authorization: Bearer $CHEAP_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"model":"gpt-4.1-mini","temperature":0,"messages":[{"role":"system","content":"Emit SieveIR only."},{"role":"user","content":"QUERY ..."}]}'

# Or compile locally with the demo pipeline:
curl -s http://localhost:43123/api/sieve \\
  -H "Content-Type: application/json" \\
  -d '{"mode":"demo","query":"${scenario.input.query.replace(/"/g, "")}","sources":[]}'`;

  const m = liveMetrics;

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <div className="wordmark">
            Sieve<span>IR</span>
          </div>
          <p className="thesis">
            A cheap-AI layer compiles noisy search into a zero-prose semi-language. The frontier model
            reads interned facts, contradictions, pruned errors, and gaps — never the raw dump.
          </p>
        </div>
        <div className="top-actions">
          <a className="btn ghost" href="/research">
            Research overview
          </a>
          <button className="btn" onClick={play} disabled={playing}>
            {playing ? "Running…" : "Play pipeline"}
          </button>
          <button className="btn primary" onClick={() => setByokOpen(true)}>
            BYOK
          </button>
        </div>
      </header>

      <DemoIntro />

      <div className="scenarios">
        {SCENARIOS.map((s) => (
          <button
            key={s.id}
            className={`scen ${s.id === scenarioId ? "active" : ""}`}
            onClick={() => setScenarioId(s.id)}
          >
            <span className="kicker">{s.kicker}</span>
            <strong>{s.label}</strong>
            <p>{s.blurb}</p>
          </button>
        ))}
      </div>

      <div className="querybar">
        <code>{scenario.input.query}</code>
        <span className="badge">{live.mode === "byok" ? "BYOK run" : "zero-key demo"}</span>
      </div>

      <div className="metrics">
        <div className="metric">
          <b>{m.rawTokens}</b>
          <span>raw tokens</span>
        </div>
        <div className="metric good">
          <b>{m.sieveTokens}</b>
          <span>SieveIR tokens</span>
        </div>
        <div className="metric good">
          <b>{m.compressionVsRaw.toFixed(2)}×</b>
          <span>compression vs raw</span>
        </div>
        <div className={`metric ${validation.zeroProse ? "good" : "warn"}`}>
          <b>{validation.proseTokens}</b>
          <span>prose tokens</span>
        </div>
        <div className="metric">
          <b>{m.contradictionsCaught}</b>
          <span>contradictions caught</span>
        </div>
        <div className="metric">
          <b>{m.errorsPruned}</b>
          <span>errors pruned</span>
        </div>
      </div>

      <section className="pipeline">
        <article className={`pane ${stage < 1 ? "dim" : ""}`}>
          <header>
            <h2>1 · Raw retrieval</h2>
            <span className="badge">{m.rawTokens} tok</span>
          </header>
          <div className="body">
            <div className="raw">{live.rawContext}</div>
          </div>
        </article>

        <article className={`pane ${stage < 2 ? "dim" : ""}`}>
          <header>
            <h2>2 · Cheap layer · SieveIR</h2>
            <span className={`badge ${shownCheck.passed ? "ok" : "bad"}`}>
              self-check {shownCheck.passed ? "pass" : "fail"}
            </span>
          </header>
          <div className="body">
            <div className="top-actions" style={{ marginBottom: 10 }}>
              <button className="btn" onClick={() => setEditing((v) => !v)}>
                {editing ? "View highlight" : "Edit IR"}
              </button>
              <button className="btn" onClick={injectProse}>
                Inject prose
              </button>
              <button className="btn" onClick={injectDanglingRef}>
                Inject broken ref
              </button>
              <button className="btn" onClick={injectCollision}>
                Inject prune collision
              </button>
              <button className="btn primary" onClick={autoRepair}>
                Auto-repair
              </button>
              <button className="btn" onClick={() => setShowSelfCheck((v) => !v)}>
                {showSelfCheck ? "Hide self-check" : "Show self-check"}
              </button>
              <button
                className="btn ghost"
                onClick={() => {
                  setIrDraft(live.ir);
                  setRepairReport(live.selfCheck);
                  setEditing(false);
                }}
              >
                Reset
              </button>
            </div>
            {showSelfCheck && <SelfCheckPanel report={shownCheck} />}
            {editing ? (
              <textarea
                className="editor"
                value={irDraft}
                onChange={(e) => {
                  setRepairReport(null);
                  setIrDraft(e.target.value);
                }}
                spellCheck={false}
              />
            ) : (
              <IrView text={irDraft} result={live} />
            )}
            {!showSelfCheck && !validation.ok && (
              <div className="issues">
                {validation.issues
                  .filter((i) => i.severity === "error")
                  .slice(0, 8)
                  .map((i, idx) => (
                    <div className="issue" key={idx}>
                      L{i.line} {i.code} {i.message}
                    </div>
                  ))}
              </div>
            )}
          </div>
        </article>

        <article className={`pane ${stage < 3 ? "dim" : ""}`}>
          <header>
            <h2>3 · Frontier synthesis</h2>
            <span className="badge">{draftSynthesis ? `c=${draftSynthesis.confidence}` : "paused"}</span>
          </header>
          <div className="body">
            {!draftSynthesis ? (
              <div className="answer">Synthesis paused. The IR failed validation, so the frontier pane will not invent an answer from prose leakage.</div>
            ) : (
              <>
                <div className="answer">{draftSynthesis.answer}</div>
                <div className="diff">
                  <div>
                    <h3>Kept</h3>
                    <ul>
                      {draftSynthesis.diff.kept.map((x) => (
                        <li key={x}>{x}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3>Reconciled</h3>
                    <ul>
                      {draftSynthesis.diff.reconciled.length ? (
                        draftSynthesis.diff.reconciled.map((x) => <li key={x}>{x}</li>)
                      ) : (
                        <li>none</li>
                      )}
                    </ul>
                  </div>
                  <div>
                    <h3>Pruned</h3>
                    <ul>
                      {draftSynthesis.diff.pruned.map((x) => (
                        <li key={x}>{x}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3>Gaps</h3>
                    <ul>
                      {draftSynthesis.diff.gaps.length ? (
                        draftSynthesis.diff.gaps.map((x) => <li key={x}>{x}</li>)
                      ) : (
                        <li>none</li>
                      )}
                    </ul>
                  </div>
                </div>
              </>
            )}
          </div>
        </article>
      </section>

      <section className="lower">
        <div className="card">
          <h2>Pareto frontier</h2>
          <p className="note">
            Utility mixes gold-fact retention with explicit contradiction recall. Raw dumps and prose
            summaries can carry both numbers without marking the conflict.
          </p>
          <ParetoPlot result={{ ...live, metrics: m }} />
          <div className="legend">
            <span>
              <i className="dot" style={{ background: "#8fd4ea" }} />
              Raw context
            </span>
            <span>
              <i className="dot" style={{ background: "#e6c15a" }} />
              Prose summary
            </span>
            <span>
              <i className="dot" style={{ background: "#c6f25a" }} />
              SieveIR
            </span>
          </div>
        </div>
        <div className="card">
          <h2>Density & cost</h2>
          <table className="table">
            <thead>
              <tr>
                <th>repr</th>
                <th>tok</th>
                <th>util</th>
                <th>recall</th>
              </tr>
            </thead>
            <tbody>
              {m.pareto.map((p) => (
                <tr key={p.id}>
                  <td>{p.label}</td>
                  <td>{p.tokens}</td>
                  <td>{p.signal.toFixed(2)}</td>
                  <td>{p.contradictionRecall.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="note" style={{ marginTop: 12 }}>
            Token cut vs raw: {Math.round((1 - m.sieveTokens / Math.max(m.rawTokens, 1)) * 100)}%.
            Illustrative frontier input at $3 / 1M tokens. On these short fixtures the cheap-layer
            pass can eat the dollar savings; the same ratio on a 20k-token RAG dump is the point of
            the layer. Zero-prose score {validation.zeroProseScore.toFixed(2)}. Signal per token{" "}
            {m.signalPerToken.toExponential(2)}.
          </p>
        </div>
      </section>

      <footer className="foot">
        <span>MIT · SieveIR v1 · demo fixtures, not live filings</span>
        <span>
          <a href="/research">Research overview</a> · Hover an IR line to decode it. The wire format
          itself stays zero-prose.
        </span>
      </footer>

      {byokOpen && (
        <div className="drawer-back" onClick={() => setByokOpen(false)}>
          <aside className="drawer" onClick={(e) => e.stopPropagation()}>
            <h2>Bring your own key</h2>
            <p className="note">
              Keys stay in this browser tab and are sent only to the allowlisted OpenAI-compatible
              host you choose. The demo never needs a server secret.
            </p>
            <div className="field">
              <label>Cheap model endpoint</label>
              <input value={cheapUrl} onChange={(e) => setCheapUrl(e.target.value)} />
            </div>
            <div className="field">
              <label>Cheap model</label>
              <input value={cheapModel} onChange={(e) => setCheapModel(e.target.value)} />
            </div>
            <div className="field">
              <label>Cheap API key</label>
              <input type="password" value={cheapKey} onChange={(e) => setCheapKey(e.target.value)} autoComplete="off" />
            </div>
            <div className="field">
              <label>Frontier endpoint</label>
              <input value={frontUrl} onChange={(e) => setFrontUrl(e.target.value)} />
            </div>
            <div className="field">
              <label>Frontier model</label>
              <input value={frontModel} onChange={(e) => setFrontModel(e.target.value)} />
            </div>
            <div className="field">
              <label>Frontier API key</label>
              <input type="password" value={frontKey} onChange={(e) => setFrontKey(e.target.value)} autoComplete="off" />
            </div>
            {byokError && <p className="issue">{byokError}</p>}
            <div className="top-actions">
              <button className="btn primary" onClick={runByok} disabled={busy || !cheapKey || !frontKey}>
                {busy ? "Calling…" : "Run cheap → frontier"}
              </button>
              <button className="btn" onClick={() => setByokOpen(false)}>
                Close
              </button>
            </div>
            <p className="note" style={{ marginTop: 16 }}>
              Allowed hosts: api.openai.com, api.groq.com, openrouter.ai, api.together.xyz,
              api.fireworks.ai, api.deepseek.com, api.mistral.ai.
            </p>
            <div className="snippet">{curl}</div>
          </aside>
        </div>
      )}
    </div>
  );
}
