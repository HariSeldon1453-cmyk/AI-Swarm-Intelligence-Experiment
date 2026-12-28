"use client";

import { useEffect, useId, useState } from "react";

const VIEWPORT_SRC = "/sieveir-demo.png";
const FULL_SRC = "/sieveir-demo-full.png";
const VIEWPORT_ALT =
  "SieveIR demo running the Earnings conflict scenario in zero-key sandbox mode, with raw retrieval, zero-prose SieveIR and self-check, and frontier synthesis";
const FULL_ALT =
  "Full-page SieveIR demo of the same zero-key Earnings conflict run, showing all three panes, the Pareto frontier chart, and the density and cost table";

export function DemoIntro() {
  const [previewOpen, setPreviewOpen] = useState(true);
  const [fullOpen, setFullOpen] = useState(false);
  const headingId = useId();
  const fullHeadingId = `${headingId}-full`;

  useEffect(() => {
    if (!fullOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setFullOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [fullOpen]);

  return (
    <section className="intro" aria-labelledby={headingId}>
      <div className="intro-head">
        <div>
          <p className="intro-kicker">Zero-key demo</p>
          <h2 id={headingId}>See the pipeline</h2>
          <p className="intro-copy">
            Raw retrieval, then zero-prose SieveIR with self-check, then frontier synthesis.
          </p>
        </div>
        <div className="intro-actions">
          <button
            className="btn"
            type="button"
            aria-expanded={previewOpen}
            onClick={() => setPreviewOpen((open) => !open)}
          >
            {previewOpen ? "Hide preview" : "Show preview"}
          </button>
          <button className="btn" type="button" onClick={() => setFullOpen(true)}>
            Full-page view
          </button>
        </div>
      </div>
      {previewOpen && (
        <figure className="intro-figure">
          <img src={VIEWPORT_SRC} alt={VIEWPORT_ALT} width={2880} height={1800} />
          <figcaption>
            Static capture of the Earnings conflict run in the zero-key sandbox. The controls in the
            image are not live. API settings and the BYOK button are hidden in this capture.
          </figcaption>
        </figure>
      )}
      {fullOpen && (
        <div className="intro-modal-back" onClick={() => setFullOpen(false)}>
          <div
            className="intro-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby={fullHeadingId}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="intro-modal-head">
              <h3 id={fullHeadingId}>Full-page demo view</h3>
              <button className="btn" type="button" onClick={() => setFullOpen(false)}>
                Close
              </button>
            </div>
            <div className="intro-modal-body">
              <img src={FULL_SRC} alt={FULL_ALT} width={2880} height={5142} />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
