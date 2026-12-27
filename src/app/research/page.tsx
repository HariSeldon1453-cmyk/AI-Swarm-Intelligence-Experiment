import type { Metadata } from "next";
import Image from "next/image";

export const metadata: Metadata = {
  title: "Research overview",
  description:
    "A cybernetic reading of SieveIR: a constrained context channel with observable validation and bounded repair feedback.",
};

const roles = [
  {
    image: "/avatar-context.svg",
    alt: "Abstract luminous field of source nodes",
    label: "01 / Context field",
    title: "Many inputs",
    copy: "Retrieved sources arrive with repeated claims, stale material, and uneven trust.",
  },
  {
    image: "/avatar-sieve.svg",
    alt: "Abstract violet and cyan geometric sieve",
    label: "02 / Sieve layer",
    title: "A typed channel",
    copy: "The compiler interns sources and emits facts, conflicts, prunes, bounds, relations, and gaps.",
  },
  {
    image: "/avatar-frontier.svg",
    alt: "Abstract green signal emerging from a hexagonal grid",
    label: "03 / Frontier model",
    title: "A checked signal",
    copy: "A downstream model can synthesize from the validated representation instead of rereading the dump.",
  },
];

const stages = [
  { number: "01", title: "Observe", copy: "A query and candidate sources define the input state." },
  { number: "02", title: "Encode", copy: "A cheap model or deterministic demo compiler emits SieveIR." },
  { number: "03", title: "Check", copy: "Validators expose leakage, broken references, and consistency failures." },
  { number: "04", title: "Correct", copy: "Supported issues can feed a bounded repair attempt before synthesis." },
];

export default function ResearchPage() {
  return (
    <main className="research-page">
      <header className="research-nav">
        <a className="research-wordmark" href="/" aria-label="SieveIR home">
          Sieve<span>IR</span>
        </a>
        <nav aria-label="Primary navigation">
          <a href="#model">Model</a>
          <a href="#evidence">Evidence</a>
          <a href="https://github.com/HariSeldon1453-cmyk/AI-Swarm-Intelligence-Experiment/blob/main/docs/cybernetic-brief.md">
            Brief
          </a>
          <a className="research-nav-cta" href="/">
            Open the demo <span aria-hidden="true">↗</span>
          </a>
        </nav>
      </header>

      <section className="research-hero">
        <div className="research-hero-copy">
          <p className="research-eyebrow">A cybernetic reading of retrieval</p>
          <h1>Give context a feedback loop.</h1>
          <p className="research-lede">
            SieveIR is a small, inspectable system for turning noisy retrieval into a typed signal:
            compile, validate, expose errors, and repair within a bounded loop.
          </p>
          <div className="research-actions">
            <a className="research-button research-button-primary" href="/">
              Explore the live demo <span aria-hidden="true">→</span>
            </a>
            <a className="research-button" href="#model">
              Read the system model
            </a>
          </div>
          <p className="research-hero-note">
            A framing lens for the prototype—not a claim of autonomous adaptation.
          </p>
        </div>
        <div className="research-hero-art" role="img" aria-label="A glowing ocean of hexagonal signal nodes">
          <div className="research-art-label">
            <span>INPUT</span>
            <i aria-hidden="true" />
            <span>IR</span>
            <i aria-hidden="true" />
            <span>FEEDBACK</span>
          </div>
          <div className="research-art-callout">
            <span>bounded repair</span>
            <b>≤ 3 attempts</b>
          </div>
        </div>
      </section>

      <section className="research-section" id="model">
        <div className="research-section-heading">
          <p className="research-eyebrow">The system boundary</p>
          <h2>Three roles. One constrained channel.</h2>
          <p>
            The profile-like illustrations are abstract system markers, not portraits of people or
            claims about three autonomous agents.
          </p>
        </div>
        <div className="research-role-grid">
          {roles.map((role) => (
            <article className="research-role" key={role.label}>
              <Image src={role.image} alt={role.alt} width={96} height={96} />
              <p className="research-role-label">{role.label}</p>
              <h3>{role.title}</h3>
              <p>{role.copy}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="research-loop" aria-labelledby="loop-title">
        <div>
          <p className="research-eyebrow">The feedback path</p>
          <h2 id="loop-title">Errors become visible before they become answers.</h2>
          <p>
            SieveIR makes selected properties machine-checkable. A failed check produces structured
            diagnostics; repair is bounded, and unresolved issues remain explicit.
          </p>
          <a
            className="research-text-link"
            href="https://github.com/HariSeldon1453-cmyk/AI-Swarm-Intelligence-Experiment/blob/main/SPEC.md"
          >
            Inspect the wire-format contract <span aria-hidden="true">→</span>
          </a>
        </div>
        <ol className="research-stages">
          {stages.map((stage) => (
            <li key={stage.number}>
              <span>{stage.number}</span>
              <div>
                <h3>{stage.title}</h3>
                <p>{stage.copy}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="research-section" id="evidence">
        <div className="research-section-heading">
          <p className="research-eyebrow">What the evidence supports</p>
          <h2>Promising fixture results; open empirical questions.</h2>
          <p>
            The reported metrics come from four small, deterministic scenarios. They are useful for
            inspecting the format and pipeline, not for claiming general retrieval performance.
          </p>
        </div>
        <div className="research-evidence-grid">
          <article className="research-evidence">
            <span className="research-evidence-mark">04</span>
            <h3>Scenarios</h3>
            <p>Earnings, SDK debugging, noisy RAG, and climate figures.</p>
          </article>
          <article className="research-evidence">
            <span className="research-evidence-mark">0</span>
            <h3>Prose tokens on wire</h3>
            <p>The fixture validator reports zero leaked prose tokens for the compiled IR.</p>
          </article>
          <article className="research-evidence">
            <span className="research-evidence-mark">≤3</span>
            <h3>Repair attempts</h3>
            <p>The self-check loop is bounded; deterministic and BYOK repair paths are inspectable.</p>
          </article>
        </div>
        <p className="research-caveat">
          Compression and contradiction metrics are fixture-specific. The short fixtures do not
          establish benefits on live or production RAG workloads. The UI’s dollar estimate uses an
          illustrative input price; on these fixtures, the cheap-layer pass can outweigh savings.
        </p>
      </section>

      <section className="research-next">
        <div>
          <p className="research-eyebrow">Open questions</p>
          <h2>Measure the loop where it matters.</h2>
        </div>
        <ul>
          <li>How does the representation behave on larger, representative retrieval sets?</li>
          <li>Which facts and conflicts survive compression across diverse domains?</li>
          <li>When does validation and repair cost less than the errors it prevents?</li>
        </ul>
      </section>

      <footer className="research-footer">
        <span>MIT · SieveIR v1 · illustrative fixtures, not live sources</span>
        <div>
          <a href="/">Open demo</a>
          <a href="https://github.com/HariSeldon1453-cmyk/AI-Swarm-Intelligence-Experiment">
            GitHub repository
          </a>
          <a href="https://github.com/HariSeldon1453-cmyk/AI-Swarm-Intelligence-Experiment/blob/main/docs/cybernetic-brief.md">
            Paper-style brief
          </a>
        </div>
      </footer>
    </main>
  );
}
