import {
  ArrowDown,
  ArrowUpRight,
  Building2,
  Scale,
} from "lucide-react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ElementType,
  type ReactNode,
} from "react";
import {
  parseCompanyDataset,
  processCompanyDataset,
  formatCroresFromLakhs,
  type CompanyStoryData,
  type ProcessedFiling,
  type TimelineEvent,
} from "./data/filings";
import { SpriteAnimation } from "./components/SpriteAnimation";
import { ContextIllustration } from "./components/ContextIllustration";
import "./App.css";

const IMPORTANT_FORMS = new Set([
  "Incorporation",
  "Share allotment",
  "Director joined",
  "Director left",
  "Loan registered",
  "Loan repaid",
  "Accounts",
]);

function Reveal({
  children,
  as: Component = "div",
  className = "",
  delay = 0,
  id,
}: {
  children: ReactNode;
  as?: ElementType;
  className?: string;
  delay?: number;
  id?: string;
}) {
  const ref = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    node.classList.add("reveal-ready");
    if (!("IntersectionObserver" in window)) {
      node.classList.add("is-visible");
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          node.classList.add("is-visible");
          observer.disconnect();
        }

      },
      { threshold: 0.12 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <Component
      ref={ref}
      id={id}
      className={`reveal ${className}`}
      style={{ "--reveal-delay": `${delay}ms` } as CSSProperties}
    >
      {children}
    </Component>
  );
}

function PlainLanguageGuide() {
  return (
    <div className="plain-language-guide">
      <h3>Plain-language financial guide</h3>
      <dl>
        <div>
          <dt>Financial year (FY)</dt>
          <dd>A reporting period, usually shown as 2023–24. It is not the same as the filing date.</dd>
        </div>
        <div>
          <dt>Revenue</dt>
          <dd>Reported sales or service income before costs are deducted. Revenue does not necessarily mean cash was received.</dd>
        </div>
        <div>
          <dt>Profit</dt>
          <dd>Money left after the reported costs are deducted. A negative profit is a loss.</dd>
        </div>
        <div>
          <dt>Revised accounts</dt>
          <dd>A later filing marked "Revised". It is used as primary for this story, while the original remains available.</dd>
        </div>
        <div>
          <dt>Lakh / crore</dt>
          <dd>A lakh is 100,000. A crore is 10 million, or 100 lakh.</dd>
        </div>
        <div>
          <dt>Primary filing</dt>
          <dd>The filing selected as the default comparison figure. The original filing remains available.</dd>
        </div>
      </dl>
    </div>
  );
}

function Term({
  term,
  explanation,
}: {
  term: string;
  explanation: string;
}) {
  return (
    <details className="inline-term">
      <summary>{term}</summary>
      <span>{explanation}</span>
    </details>
  );
}

function termExplanation(form: string): string | null {
  if (form === "Accounts") {
    return "Annual accounts are the company's reported revenue, profit and other financial figures for a reporting period.";
  }
  if (form === "Share allotment") {
    return "A share allotment is a filing that records shares being allocated. It does not by itself prove who owns them today.";
  }
  if (form === "Loan registered") {
    return "A loan registration filing records a loan being registered. It does not explain why the loan was used.";
  }
  if (form === "Loan repaid") {
    return "A loan repayment filing records a repayment amount and date. It does not explain the loan's full history.";
  }
  if (form === "Annual return") {
    return "An annual return is a filing that reports shareholder information for a reporting period.";
  }
  return null;
}

function timelineIllustration(form: string, financialYear: string | null) {
  if (form === "Incorporation") return "company" as const;
  if (form === "Share allotment") return "shares" as const;
  if (form === "Director joined" || form === "Director left") return "leadership" as const;
  if (form === "Loan registered" || form === "Loan repaid") return "loan" as const;
  if (form === "Accounts" && financialYear === "2021-22") return "revision" as const;
  if (form === "Accounts") return "growth" as const;
  return null;
}

function CountUp({
  value,
  suffix,
}: {
  value: number;
  suffix: string;
}) {
  const [display, setDisplay] = useState(0);
  const ref = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const start = () => {
      if (reducedMotion) {
        setDisplay(value);
        return;
      }
      const startedAt = performance.now();
      const duration = 850;
      const frame = (now: number) => {
        const progress = Math.min((now - startedAt) / duration, 1);
        setDisplay(value * (1 - Math.pow(1 - progress, 3)));
        if (progress < 1) requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    };
    if (!("IntersectionObserver" in window)) {
      start();
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          start();
          observer.disconnect();
        }
      },
      { threshold: 0.35 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [value]);

  return (
    <span ref={ref}>
      {formatNumber(display)}
      {suffix}
    </span>
  );
}

function formatDate(value: string | null): string {
  if (!value) return "Date not parseable";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
}

function milestoneExplanation(
  event: TimelineEvent,
  story: CompanyStoryData,
): {
  label: "Verified fact" | "Unusual pattern";
  what: string;
  why: string;
  confirm: string;
} {
  const raw = event.filing.raw;
  const filingId = raw.id;
  const filed = raw.filed;
  if (raw.form === "Incorporation") {
    return {
      label: "Verified fact",
      what: "The filing records the company's incorporation.",
      why: "It is the earliest recorded starting point in this supplied dataset.",
      confirm: `${filingId} filed ${filed}; reported capital ${typeof raw.capital_inr === "number" ? `₹${formatNumber(raw.capital_inr)}` : "not supplied"}.`,
    };
  }
  if (raw.form === "Share allotment") {
    return {
      label: "Verified fact",
      what: "The filing records a share allotment.",
      why: "It shows a recorded change in shares and the reported amount raised.",
      confirm: `${filingId} filed ${filed}; ${typeof raw.shares === "number" ? `${formatNumber(raw.shares)} shares` : "shares not supplied"} and ${typeof raw.raised_inr === "number" ? `₹${formatNumber(raw.raised_inr)} raised` : "raised amount not supplied"}.`,
    };
  }
  if (raw.form === "Director joined" || raw.form === "Director left") {
    return {
      label: "Verified fact",
      what: `The filing records a director ${raw.form === "Director joined" ? "joining" : "leaving"}.`,
      why: "It marks a recorded change in the company's director information.",
      confirm: `${filingId} filed ${filed}; named director ${typeof raw.name === "string" ? raw.name : "not supplied"}.`,
    };
  }
  if (raw.form === "Loan repaid" || raw.form === "Loan registered") {
    const registration = story.filings.find(
      (filing) => filing.raw.form === "Loan registered",
    );
    const repayment = story.filings.find(
      (filing) =>
        filing.raw.form === "Loan repaid" &&
        filing.raw.lender === registration?.raw.lender,
    );
    if (raw.form === "Loan repaid" && registration && repayment) {
      return {
        label: "Unusual pattern",
        what: `The repayment filing is dated ${repayment.raw.filed}.`,
        why: "It is dated before the registration filing for the same lender.",
        confirm: `${repayment.raw.id} dated ${repayment.raw.filed}; ${registration.raw.id} dated ${registration.raw.filed}.`,
      };
    }
    if (raw.form === "Loan registered" && registration && repayment) {
      return {
        label: "Unusual pattern",
        what: `The registration filing is dated ${registration.raw.filed}.`,
        why: "It is dated after the repayment filing for the same lender.",
        confirm: `${repayment.raw.id} dated ${repayment.raw.filed}; ${registration.raw.id} dated ${registration.raw.filed}.`,
      };
    }
  }
  if (raw.form === "Accounts") {
    return {
      label: "Verified fact",
      what: `The filing date is ${raw.filed}.`,
      why: `The figures belong to FY ${raw.financial_year ?? "unknown"}, a separate reporting period.`,
      confirm: `${filingId} filed ${filed}; FY ${raw.financial_year ?? "unknown"}; revenue ${typeof raw.revenue === "number" ? formatNumber(raw.revenue) : "not supplied"} ${typeof raw.unit === "string" ? raw.unit : ""}, profit ${typeof raw.profit === "number" ? formatNumber(raw.profit) : "not supplied"} ${typeof raw.unit === "string" ? raw.unit : ""}.`,
    };
  }
  return {
    label: "Verified fact",
    what: "The filing records this event on the stated filing date.",
    why: "It is one of the supplied records in the company's chronological journey.",
    confirm: `${filingId} filed ${filed}; original details remain available in evidence.`,
  };
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 2,
  }).format(value);
}

function formatOptionalLakhs(value: number | undefined): string {
  return value === undefined ? "Unavailable" : formatNumber(value);
}

function eventTitle(event: TimelineEvent): string {
  const raw = event.filing.raw;
  if (raw.form === "Accounts") {
    return `Accounts filed for FY ${raw.financial_year ?? "unknown"}`;
  }
  if (raw.form === "Director joined" || raw.form === "Director left") {
    return `${typeof raw.name === "string" ? raw.name : "A director"} ${
      raw.form === "Director joined" ? "joined" : "left"
    }`;
  }
  if (raw.form === "Loan registered") return "Loan registered";
  if (raw.form === "Loan repaid") return "Loan repayment filed";
  if (raw.form === "Share allotment") return "Share allotment recorded";
  if (raw.form === "Incorporation") return "Company incorporated";
  return raw.form;
}

function eventDetail(event: TimelineEvent): string {
  const raw = event.filing.raw;
  if (raw.form === "Accounts" && event.filing.accounts) {
    return `${formatNumber(event.filing.accounts.revenueLakhs)} lakh revenue · ${formatNumber(event.filing.accounts.profitLakhs)} lakh profit`;
  }
  if (raw.form === "Share allotment") {
    return `${typeof raw.shares === "number" ? formatNumber(raw.shares) : "Unknown"} shares · ${typeof raw.raised_inr === "number" ? `₹${formatNumber(raw.raised_inr)} raised` : "raised amount not supplied"}`;
  }
  if (raw.form === "Loan registered" || raw.form === "Loan repaid") {
    return `${typeof raw.amount_inr === "number" ? `₹${formatNumber(raw.amount_inr)}` : "Amount not supplied"} · ${typeof raw.lender === "string" ? raw.lender : "Lender not supplied"}`;
  }
  if (raw.form === "Incorporation") {
    return `${typeof raw.capital_inr === "number" ? `₹${formatNumber(raw.capital_inr)} reported capital` : "Capital not supplied"}`;
  }
  return "Original filing evidence is available.";
}

function evidenceLabel(filing: ProcessedFiling): string {
  return `${filing.raw.id} · ${filing.raw.form}`;
}

function EvidenceRecord({
  filing,
  highlighted,
  evidenceContext,
}: {
  filing: ProcessedFiling;
  highlighted: boolean;
  evidenceContext: string;
}) {
  const raw = filing.raw;
  const extraEntries = Object.entries(raw).filter(
    ([key]) =>
      key !== "id" &&
      key !== "form" &&
      key !== "filed" &&
      key !== "financial_year",
  );

  return (
    <article
      id={`evidence-${filing.key}`}
      className={`evidence-record ${highlighted ? "is-highlighted" : ""}`}
    >
      {highlighted && evidenceContext && (
        <p className="evidence-selection-context">
          Selected for: {evidenceContext}
        </p>
      )}
      <div className="evidence-heading">
        <div>
          <span className="evidence-id">{raw.id}</span>
          <h3>{raw.form}</h3>
        </div>
        <span className="source-index">Source index {filing.sourceIndex}</span>
      </div>
      <dl className="evidence-meta">
        <div>
          <dt>Filing date</dt>
          <dd>{raw.filed}</dd>
        </div>
        <div>
          <dt>Parsed date</dt>
          <dd>{filing.filedISO ?? "Invalid / not parseable"}</dd>
        </div>
        <div>
          <dt>Financial year</dt>
          <dd>{raw.financial_year ?? "Not applicable"}</dd>
        </div>
      </dl>
      {extraEntries.length > 0 && (
        <div className="reported-values">
          <span>Original reported values</span>
          {extraEntries.map(([key, value]) => (
            <div
              key={key}
              className={
                key === "revenue" || key === "unit"
                  ? "highlighted-source-value"
                  : ""
              }
            >
              <dt>{key.replaceAll("_", " ")}</dt>
              <dd>
                {Array.isArray(value)
                  ? value.join(", ")
                  : typeof value === "object"
                    ? JSON.stringify(value)
                    : String(value)}
              </dd>
            </div>
          ))}
        </div>
      )}
      {filing.accounts && filing.raw.form === "Accounts" && (
        <div className="source-figure-highlight">
          <span>Reported revenue in original unit</span>
          <strong>
            {formatNumber(filing.accounts.sourceRevenue)}{" "}
            {filing.accounts.sourceUnit}
          </strong>
          <small>
            Original reported profit: {formatNumber(filing.accounts.sourceProfit)}{" "}
            {filing.accounts.sourceUnit}
          </small>
        </div>
      )}
      {filing.accounts && (
        <p className="normalization-note">
          Normalized: {formatNumber(filing.accounts.revenueLakhs)} lakh
          revenue · {formatNumber(filing.accounts.profitLakhs)} lakh profit
          from {filing.accounts.sourceUnit}.
        </p>
      )}
    </article>
  );
}

function EvidenceExplorer({
  story,
  selectedKeys,
  onShowAll,
  showAll,
  evidenceContext,
}: {
  story: CompanyStoryData;
  selectedKeys: readonly string[];
  onShowAll: () => void;
  showAll: boolean;
  evidenceContext: string;
}) {
  const selectedSet = useMemo(() => new Set(selectedKeys), [selectedKeys]);
  const visible = showAll
    ? story.filings
    : selectedKeys.length
      ? story.filings.filter((filing) => selectedSet.has(filing.key))
      : [];

  return (
    <Reveal as="div" className="evidence-explorer" id="evidence">
      <div className="section-heading">
        <p className="eyebrow">EVIDENCE EXPLORER</p>
        <h2>Read the original records.</h2>
        <p>
          Every item below is an original filing from the supplied dataset.
          Normalized values are shown separately and never replace the source.
        </p>
      </div>
      <div className="evidence-toolbar">
        <span>
          {showAll
            ? `All ${story.rawFilings.length} original records`
            : selectedKeys.length
              ? `${visible.length} selected evidence record${visible.length === 1 ? "" : "s"}`
              : "Choose an evidence link to inspect a filing"}
        </span>
        {selectedKeys.length > 0 &&
          !showAll &&
          visible.length < story.rawFilings.length && (
          <button type="button" onClick={onShowAll}>
            Show all {story.rawFilings.length} records
          </button>
        )}
      </div>
      {selectedKeys.length > 0 && evidenceContext && (
        <div className="evidence-context-banner">
          <span>Evidence relationship</span>
          <strong>{evidenceContext}</strong>
          <p>
            The highlighted records are the original filings selected for this
            clue. The source values and units remain unchanged.
          </p>
        </div>
      )}
      {!showAll && selectedKeys.length === 0 && (
        <div className="evidence-prompt">
          <p>
            Evidence is shown only when you choose a timeline event, financial
            filing, or finding. This keeps the five-minute story focused.
          </p>
          <button type="button" onClick={onShowAll}>
            Show all {story.rawFilings.length} original records
          </button>
        </div>
      )}
      <div className="evidence-grid">
        {visible.map((filing) => (
          <EvidenceRecord
            key={filing.key}
            filing={filing}
            highlighted={selectedSet.has(filing.key)}
            evidenceContext={evidenceContext}
          />
        ))}
      </div>
    </Reveal>
  );
}

function FindingCard({
  title,
  classification,
  whatFound,
  simpleWords,
  whyMatters,
  knownUnknown,
  evidenceKeys,
  onEvidence,
  visual,
}: {
  title: string;
  classification: "Verified fact" | "Unusual pattern" | "Missing information";
  whatFound: string;
  simpleWords: string;
  whyMatters: string;
  knownUnknown: string;
  evidenceKeys: readonly string[];
  onEvidence: (keys: readonly string[]) => void;
  visual?: ReactNode;
}) {
  return (
    <article className="finding-card">
      <span className={`finding-classification ${classification.toLowerCase().replaceAll(" ", "-")}`}>
        {classification}
      </span>
      <h3>{title}</h3>
      {visual}
      <ul className="finding-bullets">
        <li><b>What we found:</b> {whatFound}</li>
        <li><b>In simple words:</b> {simpleWords}</li>
        <li><b>Why it matters:</b> {whyMatters}</li>
        <li><b>What we know and don't know:</b> {knownUnknown}</li>
      </ul>
      {evidenceKeys.length > 0 ? (
        <>
          <span className="source-label">Source</span>
          <button type="button" onClick={() => onEvidence(evidenceKeys)}>
            Inspect original filing records <ArrowUpRight size={16} />
          </button>
        </>
      ) : (
        <span className="no-evidence">Source: no filing evidence exists in the supplied dataset.</span>
      )}
    </article>
  );
}

function FindingVisual({
  type,
  story,
}: {
  type: "revenue" | "revised" | "missing" | "loan" | "duplicate";
  story: CompanyStoryData;
}) {
  if (type === "revenue") {
    const values = ["2022-23", "2023-24", "2024-25"].map(
      (financialYear) =>
        story.accountsByYear.find(
          (group) => group.financialYear === financialYear,
        )?.primary.accounts?.revenueLakhs,
    );
    return (
      <div className="finding-visual revenue-visual">
        <ContextIllustration variant="growth" caption="Illustrative revenue trend" compact />
        {values.map((value, index) => (
          <div key={["2022-23", "2023-24", "2024-25"][index]}>
            <span>FY {["2022-23", "2023-24", "2024-25"][index]}</span>
            <strong>
              {value === undefined
                ? "Unavailable"
                : index === 1
                  ? `₹${formatNumber(value)} lakh`
                  : `₹${formatCroresFromLakhs(value)} crore`}
            </strong>
          </div>
        ))}
      </div>
    );
  }

  if (type === "revised") {
    const filings = story.accountsByYear.find(
      (group) => group.financialYear === "2021-22",
    )?.filings ?? [];
    return (
      <div className="finding-visual revised-visual">
        <ContextIllustration variant="revision" caption="Illustrative document revision" compact />
        {filings.map((filing) => (
          <div key={filing.key}>
            <span>{filing.raw.note === "Revised" ? "Revised" : "Original"} · {filing.raw.id}</span>
            <strong>
              {filing.accounts
                ? `${formatNumber(filing.accounts.revenueLakhs)} lakh revenue`
                : "Revenue unavailable"}
            </strong>
            <small>
              {filing.accounts
                ? `${formatNumber(filing.accounts.profitLakhs)} lakh profit`
                : "Profit unavailable"}
            </small>
          </div>
        ))}
      </div>
    );
  }

  if (type === "missing") {
    return (
      <div className="finding-visual missing-visual">
        <ContextIllustration variant="missing" caption="Illustrative missing record" compact />
        <div><span>FY 2020–21</span><strong>Accounts filing not present</strong></div>
      </div>
    );
  }

  if (type === "loan") {
    const repayment = story.filings.find((filing) => filing.raw.form === "Loan repaid");
    const registration = story.filings.find((filing) => filing.raw.form === "Loan registered");
    return (
      <div className="finding-visual loan-visual">
        <ContextIllustration variant="loan" caption="Illustrative loan timeline" compact />
        <div><span>Repayment filing</span><strong>{repayment?.raw.filed ?? "Unavailable"}</strong></div>
        <div><span>Registration filing</span><strong>{registration?.raw.filed ?? "Unavailable"}</strong></div>
      </div>
    );
  }
  const duplicate = story.duplicateGroups.find((group) => group.id === "S1081");
  return (
    <div className="finding-visual duplicate-visual">
      <div><span>S1081 · source index {duplicate?.records[0]?.sourceIndex ?? "?"}</span><strong>Identical financial information</strong></div>
      <div><span>S1081 · source index {duplicate?.records[1]?.sourceIndex ?? "?"}</span><strong>Identical financial information</strong></div>
      <small>Dates differ in format: 29/10/2019 and 2019-10-29</small>
    </div>
  );
}

type InvestigationClue = {
  readonly title: string;
  readonly eyebrow: string;
  readonly content: ReactNode;
  readonly evidenceKeys: readonly string[];
  readonly evidenceLabel: string;
  readonly question: string;
  readonly explanation: string;
};

type InvestigationDefinition = {
  readonly id: string;
  readonly title: string;
  readonly intro: string;
  readonly clues: readonly InvestigationClue[];
};

function FollowTheClues({
  investigation,
  onEvidence,
}: {
  investigation: InvestigationDefinition;
  onEvidence: (keys: readonly string[], context?: string) => void;
}) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [showExplanation, setShowExplanation] = useState(false);
  const current = investigation.clues[currentIndex];
  const progress = ((currentIndex + 1) / investigation.clues.length) * 100;
  const goToClue = (index: number) => {
    setCurrentIndex(index);
    setShowExplanation(false);
  };

  return (
    <section className="follow-clues" aria-labelledby="follow-clues-title">
      <div className="investigation-heading">
        <p className="eyebrow">FOLLOW THE CLUES</p>
        <h2 id="follow-clues-title">{investigation.title}</h2>
        <p>{investigation.intro}</p>
      </div>
      <div className="investigation-progress" aria-label={`Clue ${currentIndex + 1} of ${investigation.clues.length}`}>
        <span style={{ width: `${progress}%` }} />
      </div>
      <div className="investigation-trail">
        {investigation.clues.map((clue, index) => (
          <button
            type="button"
            key={clue.title}
            className={`investigation-step ${index === currentIndex ? "is-current" : ""} ${index < currentIndex ? "is-past" : ""}`}
            onClick={() => goToClue(index)}
            aria-current={index === currentIndex ? "step" : undefined}
          >
            <span>{index + 1}</span>
            <b>{clue.eyebrow}</b>
          </button>
        ))}
      </div>
      <article className="clue-panel" key={current.title}>
        <div className="clue-number">CLUE {currentIndex + 1}</div>
        <h3>{current.title}</h3>
        <div className="clue-content">{current.content}</div>
        <div className="clue-question">
          <span>Think about this</span>
          <p>{current.question}</p>
        </div>
        <button
          type="button"
          className="show-explanation"
          aria-expanded={showExplanation}
          onClick={() => setShowExplanation((visible) => !visible)}
        >
          {showExplanation ? "Hide explanation" : "Show explanation"}
        </button>
        {showExplanation && (
          <div className="clue-explanation">
            <span>Plain-language explanation</span>
            <p>{current.explanation}</p>
          </div>
        )}
        {current.evidenceKeys.length > 0 && (
          <button
            type="button"
            className="clue-evidence"
            onClick={() =>
              onEvidence(current.evidenceKeys, current.evidenceLabel)
            }
          >
            {current.evidenceLabel} <ArrowUpRight size={16} />
          </button>
        )}
      </article>
      <div className="clue-navigation">
        <button
          type="button"
          onClick={() =>
            goToClue(Math.max(0, currentIndex - 1))
          }
          disabled={currentIndex === 0}
        >
          ← Back
        </button>
        <span>Clue {currentIndex + 1} of {investigation.clues.length}</span>
        <button
          type="button"
          onClick={() =>
            goToClue(
              Math.min(investigation.clues.length - 1, currentIndex + 1),
            )
          }
          disabled={currentIndex === investigation.clues.length - 1}
        >
          Next →
        </button>
      </div>
    </section>
  );
}

function FinancialChart({ story }: { story: CompanyStoryData }) {
  const groups = story.accountsByYear;
  const firstYear = groups[0]?.yearStart;
  const lastYear = groups.at(-1)?.yearStart;
  const chartGroups =
    firstYear !== undefined && lastYear !== undefined
      ? Array.from({ length: lastYear - firstYear + 1 }, (_, offset) => {
          const yearStart = firstYear + offset;
          return (
            groups.find((group) => group.yearStart === yearStart) ?? null
          );
        })
      : [];
  const width = 920;
  const height = 360;
  const padX = 48;
  const padTop = 24;
  const padBottom = 55;
  const plotHeight = height - padTop - padBottom;
  const x = (index: number) =>
    padX +
    (index * (width - padX * 2)) /
      Math.max(chartGroups.length - 1, 1);
  const point = (
    index: number,
    value: number,
    y: (value: number) => number,
  ) => `${x(index)},${y(value)}`;
  const makeScale = (metric: "revenueLakhs" | "profitLakhs") => {
    const values = groups
      .map((group) => group.primary.accounts?.[metric])
      .filter((value): value is number => value !== undefined);
    const max = Math.max(...values, 1);
    const min = metric === "profitLakhs" ? Math.min(...values, 0) : 0;
    const y = (value: number) =>
      padTop + ((max - value) / Math.max(max - min, 1)) * plotHeight;
    return { max, min, y };
  };
  const revenueScale = makeScale("revenueLakhs");
  const profitScale = makeScale("profitLakhs");
  const makeSegments = (
    metric: "revenueLakhs" | "profitLakhs",
    y: (value: number) => number,
  ) => {
    const segments: string[] = [];
    let current: string[] = [];
    chartGroups.forEach((group, index) => {
      const value = group?.primary.accounts?.[metric];
      if (value === undefined) {
        if (current.length) segments.push(current.join(" "));
        current = [];
      } else {
        current.push(point(index, value, y));
      }
    });
    if (current.length) segments.push(current.join(" "));
    return segments;
  };
  const revenueSegments = makeSegments("revenueLakhs", revenueScale.y);
  const profitSegments = makeSegments("profitLakhs", profitScale.y);
  const missingIndex = chartGroups.findIndex((group) => group === null);
  const chartRef = useRef<HTMLDivElement | null>(null);
  const [chartVisible, setChartVisible] = useState(
    () =>
      typeof window === "undefined" ||
      !("IntersectionObserver" in window),
  );
  useEffect(() => {
    const node = chartRef.current;
    if (!node) return;
    if (!("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setChartVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.2 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const chartPanel = (
    metric: "revenueLakhs" | "profitLakhs",
    title: string,
    description: string,
    segments: readonly string[],
    scale: { max: number; min: number; y: (value: number) => number },
    lineClass: string,
    dotClass: string,
  ) => (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-labelledby={`${metric}-title ${metric}-desc`}
    >
      <title id={`${metric}-title`}>{title}</title>
      <desc id={`${metric}-desc`}>{description}</desc>
      {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
        const value = scale.max - ratio * (scale.max - scale.min);
        return (
          <g key={ratio}>
            <line
              x1={padX}
              x2={width - padX}
              y1={scale.y(value)}
              y2={scale.y(value)}
              className="grid-line"
            />
            <text x={4} y={scale.y(value) + 4} className="axis-label">
              {formatNumber(value)}
            </text>
          </g>
        );
      })}
      {segments.map((points, index) => (
        <polyline
          key={`${metric}-${index}`}
          points={points}
          className={lineClass}
          pathLength="1"
        />
      ))}
      {chartGroups.map((group, index) => (
        <g key={group?.financialYear ?? `missing-${index}`}>
          {group?.primary.accounts && (
            <circle
              cx={x(index)}
              cy={scale.y(group.primary.accounts[metric])}
              r="5"
              className={dotClass}
            />
          )}
          <text
            x={x(index)}
            y={height - 18}
            textAnchor="middle"
            className="year-label"
          >
            {group?.financialYear ??
              `${firstYear! + index}-${String(firstYear! + index + 1).slice(-2)}`}
          </text>
        </g>
      ))}
      {missingIndex >= 0 && (
        <line
          x1={x(missingIndex)}
          x2={x(missingIndex)}
          y1={padTop}
          y2={height - padBottom}
          className="missing-line"
        />
      )}
    </svg>
  );

  return (
    <div
      ref={chartRef}
      className={`chart-wrap ${chartVisible ? "chart-visible" : ""}`}
    >
      <div className="chart-panel">
        <h3>Revenue · lakh</h3>
        {chartPanel(
          "revenueLakhs",
          "Revenue by financial year",
          "Primary accounts revenue normalized to lakhs. Missing FY 2020–21 is shown as a gap and not zero.",
          revenueSegments,
          revenueScale,
          "revenue-line",
          "revenue-dot",
        )}
      </div>
      <div className="chart-panel">
        <h3>Profit · lakh</h3>
        {chartPanel(
          "profitLakhs",
          "Profit by financial year",
          "Primary accounts profit normalized to lakhs. Missing FY 2020–21 is shown as a gap and not zero.",
          profitSegments,
          profitScale,
          "profit-line",
          "profit-dot",
        )}
      </div>
      <div className="chart-legend">
        <span><i className="revenue-key" />Revenue · lakh</span>
        <span><i className="profit-key" />Profit · lakh</span>
        <span><i className="missing-key" />Missing FY 2020–21</span>
      </div>
      <p className="chart-note">
        The charts use primary accounts filings only. FY 2020–21 is shown as a
        gap, not zero. Each chart has its own Y-axis scale. A revised filing is
        marked in the accounts table.
      </p>
    </div>
  );
}

function App() {
  const [story, setStory] = useState<CompanyStoryData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<readonly string[]>([]);
  const [evidenceShowAll, setEvidenceShowAll] = useState(false);
  const [evidenceContext, setEvidenceContext] = useState("");
  const [readingProgress, setReadingProgress] = useState(0);
  const [activeSection, setActiveSection] = useState("glance");

  useEffect(() => {
    fetch("/filings.json")
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json();
      })
      .then((value) => {
        setStory(processCompanyDataset(parseCompanyDataset(value)));
      })
      .catch((cause: unknown) => {
        setError(
          cause instanceof Error ? cause.message : "Unknown loading error",
        );
      });
  }, []);

  useEffect(() => {
    const updateReadingState = () => {
      const total = document.documentElement.scrollHeight - window.innerHeight;
      setReadingProgress(
        total > 0 ? Math.min(100, Math.max(0, (window.scrollY / total) * 100)) : 0,
      );
      const sectionIds = ["glance", "journey", "financials", "attention", "takeaway"];
      let current = sectionIds[0];
      for (const id of sectionIds) {
        const element = document.getElementById(id);
        if (element && element.getBoundingClientRect().top <= 180) current = id;
      }
      setActiveSection(current);
    };
    const frame = requestAnimationFrame(updateReadingState);
    window.addEventListener("scroll", updateReadingState, { passive: true });
    window.addEventListener("resize", updateReadingState);
    return () => {
      window.removeEventListener("scroll", updateReadingState);
      window.removeEventListener("resize", updateReadingState);
      cancelAnimationFrame(frame);
    };
  }, []);

  const showEvidence = (keys: readonly string[], context?: string) => {
    setSelectedKeys(keys);
    setEvidenceShowAll(false);
    setEvidenceContext(context ?? "");
    requestAnimationFrame(() =>
      document.getElementById("evidence")?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
      }),
    );
  };

  const duplicateKeys = useMemo(
    () =>
      new Set(
        story?.duplicateGroups.flatMap((group) =>
          group.records.map((record) => record.key),
        ) ?? [],
      ),
    [story],
  );

  const importantEvents = useMemo(
    () => {
      if (!story) return [];
      const selectedAccounts = new Set(
        [
          story.accountsByYear[0]?.primary,
          story.accountsByYear.find(
            (group) => group.financialYear === "2021-22",
          )?.primary,
          story.latestAccounts,
          ...story.accountsByYear
            .filter(
              (group) =>
                ["2022-23", "2023-24"].includes(group.financialYear) ||
                (group.primary.accounts?.profitLakhs ?? 0) < 0,
            )
            .map((group) => group.primary),
        ]
          .filter((filing): filing is ProcessedFiling => filing !== undefined)
          .map((filing) => filing.key),
      );
      const filtered = story.timeline.filter((event) =>
        event.filing.raw.form === "Accounts"
          ? selectedAccounts.has(event.filing.key) ||
            duplicateKeys.has(event.filing.key)
          : IMPORTANT_FORMS.has(event.filing.raw.form),
      );
      const seenDuplicateIds = new Set<string>();
      return filtered.filter((event) => {
        const duplicateGroup = story.duplicateGroups.find((group) =>
          group.records.some((record) => record.key === event.filing.key),
        );
        if (!duplicateGroup) return true;
        if (seenDuplicateIds.has(duplicateGroup.id)) return false;
        seenDuplicateIds.add(duplicateGroup.id);
        return true;
      });
    },
    [story, duplicateKeys],
  );
  const tableRows = useMemo(() => {
    if (!story) return [];
    const firstYear = story.accountsByYear[0]?.yearStart;
    const lastYear = story.accountsByYear.at(-1)?.yearStart;
    if (firstYear === undefined || lastYear === undefined) return [];
    return Array.from(
      { length: lastYear - firstYear + 1 },
      (_, offset) => {
        const yearStart = firstYear + offset;
        const group = story.accountsByYear.find(
          (candidate) => candidate.yearStart === yearStart,
        );
        return {
          financialYear: group?.financialYear ??
            `${yearStart}-${String(yearStart + 1).slice(-2)}`,
          group: group ?? null,
        };
      },
    );
  }, [story]);

  const lossYears = useMemo(
    () =>
      story?.accountsByYear
        .filter((group) => (group.primary.accounts?.profitLakhs ?? 0) < 0)
        .map((group) => group.financialYear) ?? [],
    [story],
  );
  const lossFilings = useMemo(
    () =>
      story?.accountsByYear
        .filter((group) => (group.primary.accounts?.profitLakhs ?? 0) < 0)
        .map((group) => group.primary) ?? [],
    [story],
  );

  const findingCards = useMemo(() => {
    if (!story) return [];
    const duplicate = story.duplicateGroups.find(
      (group) => group.id === "S1081",
    );
    const revised = story.accountsByYear.find(
      (group) => group.financialYear === "2021-22",
    );
    const registration = story.filings.find(
      (filing) => filing.raw.form === "Loan registered",
    );
    const repayment = story.filings.find(
      (filing) =>
        filing.raw.form === "Loan repaid" &&
        filing.raw.lender === registration?.raw.lender,
    );
    const original2021 = revised?.filings.find(
      (filing) => filing.raw.note !== "Revised",
    );
    const revised2021 = revised?.filings.find(
      (filing) => filing.raw.note === "Revised",
    );
    const duplicatePrimary = story.accountsByYear.find(
      (group) => group.financialYear === "2018-19",
    )?.primary;
    const revisedVisual = (
      <FindingVisual type="revised" story={story} />
    );
    const missingVisual = (
      <FindingVisual type="missing" story={story} />
    );
    const loanVisual = (
      <FindingVisual type="loan" story={story} />
    );
    const duplicateVisual = (
      <FindingVisual type="duplicate" story={story} />
    );
    return [
      {
        title: "Revised FY 2021–22 accounts",
        classification: "Unusual pattern" as const,
        whatFound:
          original2021 && revised2021
            ? `${original2021.raw.id} is original: ${formatOptionalLakhs(original2021.accounts?.revenueLakhs)} lakh revenue and ${formatOptionalLakhs(original2021.accounts?.profitLakhs)} lakh profit. ${revised2021.raw.id} is revised: ${formatOptionalLakhs(revised2021.accounts?.revenueLakhs)} lakh revenue and ${formatOptionalLakhs(revised2021.accounts?.profitLakhs)} lakh profit.`
            : "The original and revised FY 2021–22 filings were not found.",
        simpleWords:
          "A revised filing is a later filing marked Revised. It replaces the original as the primary comparison figure, but the original remains evidence.",
        whyMatters:
          "Visitors should not mix original and revised figures. The revised filing changes both revenue and profit.",
        knownUnknown:
          "The filings confirm the two sets of figures and the Revised label. They do not explain why the figures changed.",
        evidenceKeys: revised?.filings.map((filing) => filing.key) ?? [],
        visual: revisedVisual,
      },
      {
        title: "Missing FY 2020–21 accounts",
        classification: "Missing information" as const,
        whatFound:
          "No Accounts filing for FY 2020–21 appears between the available accounts years.",
        simpleWords:
          "The supplied dataset has a blank for FY2020–21. A blank does not mean zero revenue or that the company stopped operating.",
        whyMatters:
          "A missing year should remain visible as unavailable information rather than being silently omitted or treated as zero.",
        knownUnknown:
          "The dataset confirms that no FY2020–21 Accounts filing is present. It cannot prove whether another filing exists elsewhere or what activity occurred.",
        evidenceKeys: [],
        visual: missingVisual,
      },
      {
        title: "Loan repayment precedes registration",
        classification: "Unusual pattern" as const,
        whatFound:
          repayment && registration
            ? `${repayment.raw.id} repayment is dated ${repayment.raw.filed}. ${registration.raw.id} registration is dated ${registration.raw.filed}.`
            : "The loan registration and repayment records were not found.",
        simpleWords:
          "The filing that says repayment happened appears before the filing that says the loan was registered.",
        whyMatters:
          "The date order deserves attention before anyone assumes a loan sequence.",
        knownUnknown:
          "Both dates are confirmed. The records do not explain whether a date is incorrect, whether these are different loans, or whether another event is missing.",
        evidenceKeys:
          repayment && registration
            ? [repayment.key, registration.key]
            : [],
        visual: loanVisual,
      },
      {
        title: "Duplicate filing S1081",
        classification: "Unusual pattern" as const,
        whatFound:
          duplicate
            ? `S1081 appears twice at source indices ${duplicate.records.map((record) => record.sourceIndex).join(" and ")}. Both records contain identical financial information. The date strings are 29/10/2019 and 2019-10-29.`
            : "The duplicate S1081 group was not found.",
        simpleWords:
          "The same filing ID appears twice. One date is written day/month/year and the other year-month-day, but both dates mean 29 October 2019.",
        whyMatters:
          "A duplicate ID could otherwise be counted twice or mistaken for two separate filings.",
        knownUnknown:
          duplicatePrimary
            ? `Both records remain in evidence. For FY2018–19, source index ${duplicatePrimary.sourceIndex} is selected as the primary comparison record. The supplied records do not establish whether the duplicate is a repeat, correction or separate submission.`
            : "Both records remain in evidence. The supplied records do not establish why the duplicate exists.",
        evidenceKeys: duplicate?.records.map((record) => record.key) ?? [],
        visual: duplicateVisual,
      },
    ];
  }, [story]);

  const revenueInvestigation = useMemo<InvestigationDefinition | null>(() => {
    if (!story) return null;
    const year202223 = story.accountsByYear.find(
      (group) => group.financialYear === "2022-23",
    );
    const year202324 = story.accountsByYear.find(
      (group) => group.financialYear === "2023-24",
    );
    const year202425 = story.accountsByYear.find(
      (group) => group.financialYear === "2024-25",
    );
    if (!year202223 || !year202324 || !year202425) return null;
    const revenue202223 = year202223.primary.accounts?.revenueLakhs;
    const revenue202324 = year202324.primary.accounts?.revenueLakhs;
    const revenue202425 = year202425.primary.accounts?.revenueLakhs;
    if (
      revenue202223 === undefined ||
      revenue202324 === undefined ||
      revenue202425 === undefined
    ) return null;
    const evidenceKeys = [
      year202223.primary.key,
      year202324.primary.key,
      year202425.primary.key,
    ];
    return {
      id: "revenue-fluctuation",
      title: "Follow the clues: the revenue fluctuation",
      intro:
        "Start with the largest unusual pattern in the supplied accounts records. Follow the sequence, inspect the filings, and decide what the records can and cannot prove.",
      clues: [
        {
          title: "Something changed",
          eyebrow: "A large reported decline",
          evidenceKeys: [year202223.primary.key, year202324.primary.key],
          evidenceLabel: "Inspect the two revenue filings",
          question:
            "What do you notice about the two numbers and their units?",
          explanation:
            `The first filing reports ${formatCroresFromLakhs(revenue202223)} crore. The second reports ${formatNumber(revenue202324)} lakh. Because a crore is 100 lakh, ${formatNumber(revenue202324)} lakh is much smaller.`,
          content: (
            <div className="clue-comparison">
              <ContextIllustration variant="growth" caption="Illustrative revenue comparison" compact />
              <div><span>FY2022–23</span><strong>₹{formatCroresFromLakhs(revenue202223)} crore</strong><small>{year202223.primary.raw.id}</small></div>
              <div><span>FY2023–24</span><strong>₹{formatNumber(revenue202324)} lakh</strong><small>{year202324.primary.raw.id}</small></div>
              <p>
                Reported revenue changed from ₹{formatCroresFromLakhs(revenue202223)} crore
                to ₹{formatNumber(revenue202324)} lakh.
              </p>
            </div>
          ),
        },
        {
          title: "Something changed again",
          eyebrow: "A large reported increase",
          evidenceKeys,
          evidenceLabel: "Inspect all three revenue filings",
          question:
            "Why might equal-sized comparison cards be misleading?",
          explanation:
            `The cards show the figures clearly, but their equal visual size does not mean equal value. FY2023–24 is ${formatNumber(revenue202324)} lakh, which is ${formatCroresFromLakhs(revenue202324)} crore. The three-year view is not a proportional bar chart.`,
          content: (
            <div className="clue-comparison three-years">
              <ContextIllustration variant="growth" caption="Illustrative three-year trend" compact />
              <div><span>FY2022–23</span><strong>₹{formatCroresFromLakhs(revenue202223)} crore</strong></div>
              <div><span>FY2023–24</span><strong>₹{formatNumber(revenue202324)} lakh</strong></div>
              <div><span>FY2024–25</span><strong>₹{formatCroresFromLakhs(revenue202425)} crore</strong></div>
              <p>
                Reported revenue then rose to ₹{formatCroresFromLakhs(revenue202425)} crore
                in FY2024–25.
              </p>
              <p className="scale-note">
                The cards are equal-sized for readability, not to show a
                proportional bar. FY2023–24 is {formatNumber(revenue202324)} lakh, which is
                ₹{formatCroresFromLakhs(revenue202324)} crore. It is much
                smaller than {formatCroresFromLakhs(revenue202223)} crore and
                {formatCroresFromLakhs(revenue202425)} crore.
              </p>
            </div>
          ),
        },
        {
          title: "Investigate the records",
          eyebrow: "Original units and filing IDs",
          evidenceKeys,
          evidenceLabel: "Open the three original filing records",
          question:
            "Which filing IDs and source units should you check?",
          explanation:
            `${year202223.primary.raw.id} reports FY2022–23 revenue in ${year202223.primary.accounts?.sourceUnit}. ${year202324.primary.raw.id} and ${year202425.primary.raw.id} report FY2023–24 and FY2024–25 revenue in ${year202324.primary.accounts?.sourceUnit}. The original units remain available in the evidence.`,
          content: (
            <div className="clue-source-grid">
              {[year202223, year202324, year202425].map((group) => (
                <div className="clue-source" key={group.primary.key}>
                  <span>{group.financialYear} · {group.primary.raw.id}</span>
                  <strong>
                    {group.primary.accounts
                      ? `${formatNumber(group.primary.accounts.sourceRevenue)} ${group.primary.accounts.sourceUnit}`
                      : "Revenue unavailable"}
                  </strong>
                  <small>
                    {group.primary.accounts
                      ? `Profit: ${formatNumber(group.primary.accounts.sourceProfit)} ${group.primary.accounts.sourceUnit}`
                      : "Profit unavailable"}
                  </small>
                  <small>Filed: {group.primary.raw.filed}</small>
                </div>
              ))}
              <p>The original units are preserved. The filings do not establish the reason for the fluctuation.</p>
            </div>
          ),
        },
        {
          title: "What should we conclude?",
          eyebrow: "A pattern, not a proven cause",
          evidenceKeys,
          evidenceLabel: "Revisit the three supporting filings",
          question:
            "What can we conclude, and what remains unknown?",
          explanation:
            "We can verify that the reported figures changed dramatically. We cannot determine the cause from these filings alone.",
          content: (
            <div className="clue-conclusion">
              <ContextIllustration variant="missing" caption="Illustrative unanswered question" compact />
              <ul>
                <li className="verified-fact"><b>Verified fact:</b> The reported revenue changed dramatically across the three primary filings.</li>
                <li className="unusual-pattern"><b>Unusual pattern:</b> The pattern deserves further investigation.</li>
                <li className="unknown-explanation"><b>Unknown cause:</b> We cannot determine the reason from the supplied records alone.</li>
              </ul>
            </div>
          ),
        },
      ],
    };
  }, [story]);

  if (error) {
    return (
      <main className="state-page">
        <h1>Unable to load the company story</h1>
        <p>{error}</p>
      </main>
    );
  }

  if (!story) {
    return (
      <main className="state-page">
        <p>Loading company filing records…</p>
      </main>
    );
  }

  const incorporation = story.filings.find(
    (filing) => filing.raw.form === "Incorporation",
  );
  const incorporationYear = incorporation?.filedISO?.slice(0, 4) ?? "Unknown";
  const latestYear = story.latestAccounts?.raw.financial_year ?? "Unknown";
  const latestRevenue = story.latestAccounts?.accounts?.revenueLakhs;
  const latestProfit = story.latestAccounts?.accounts?.profitLakhs;
  const profit202324 = story.accountsByYear.find(
    (group) => group.financialYear === "2023-24",
  )?.primary.accounts?.profitLakhs;
  const profit202425 = story.accountsByYear.find(
    (group) => group.financialYear === "2024-25",
  )?.primary.accounts?.profitLakhs;

  return (
    <main className="story-page">
      <div className="reading-progress" aria-hidden="true">
        <span style={{ width: `${readingProgress}%` }} />
      </div>
      <nav className="navbar">
        <div className="brand"><Building2 size={21} />FILESURE / STORIES</div>
        <a href="#evidence">Evidence</a>
      </nav>
      <nav className="section-navigation" aria-label="Five-minute reading journey">
        {[
          ["glance", "1 · At a glance"],
          ["journey", "2 · Journey"],
          ["financials", "3 · Financial story"],
          ["attention", "4 · Worth noticing"],
          ["takeaway", "5 · Takeaway"],
        ].map(([id, label]) => (
          <a
            key={id}
            href={`#${id}`}
            className={activeSection === id ? "is-active" : ""}
          >
            {label}
          </a>
        ))}
      </nav>

      <section className="opening" id="glance">
        <p className="eyebrow">1 · COMPANY AT A GLANCE</p>
        <p className="eyebrow">A COMPANY'S STORY · {incorporationYear} to FY {latestYear}</p>
        <h1 className="company-name">{story.company.name}</h1>
        <p className="opening-intro">
          The story in one minute: three things to know before you explore.
        </p>
        <div className="opening-summary">
          <p><b>1 · Recorded start:</b> incorporation in {incorporationYear}.</p>
          <p><b>2 · Latest reported position:</b> FY {latestYear} primary accounts report {latestRevenue !== undefined ? `₹${formatCroresFromLakhs(latestRevenue)} crore revenue` : "unavailable revenue"} and {latestProfit !== undefined ? `₹${formatCroresFromLakhs(latestProfit)} crore profit` : "unavailable profit"}.</p>
          <p>
            <b>3 · Records deserve attention:</b> revised FY2021–22 accounts,
            missing FY2020–21 accounts, duplicate S1081, loan dates out of
            sequence, and unusually large revenue changes.
          </p>
        </div>
        <div className="opening-facts">
          <div>
            <span>Incorporated</span>
            <strong>{incorporationYear}</strong>
          </div>
          <div>
            <span>Latest available FY</span>
            <strong>{latestYear}</strong>
          </div>
          <div>
            <span>Original records</span>
            <strong>{story.rawFilings.length}</strong>
          </div>
        </div>
        <p className="dataset-note">
          <Scale size={17} /> Fact label: {story.company.note}
        </p>
        <p className="dataset-note">
          The supplied records do not confirm the company's business activity.
          The name "Packaging" is not evidence of the actual activity.
        </p>
        <a className="explore-button" href="#journey">
          Enter the journey <ArrowDown size={18} />
        </a>
      </section>

      <Reveal
        as="section"
        className="section journey-section journey-immediate"
        id="journey"
      >
        <div className="section-heading">
          <p className="eyebrow">2 · THE COMPANY'S JOURNEY</p>
          <h2>Events in the order they were filed.</h2>
          <div className="journey-intro">
            <Term term="Filing date" explanation="The date shown on the filing record." /> and{" "}
            <Term term="Financial year" explanation="A reporting period, shown as 2023–24. It is separate from the filing date." /> are not the same.
            {" "}<Term term="Annual return" explanation="A filing that reports shareholder information for a reporting period." />
          </div>
        </div>
        <div className="timeline">
          {importantEvents.map((event) => {
            const duplicateGroup = story.duplicateGroups.find((group) =>
              group.records.some((record) => record.key === event.filing.key),
            );
            const evidenceKeys =
              duplicateGroup?.records.map((record) => record.key) ??
              [event.filing.key];
            return (
            <article
              className={`timeline-event ${duplicateGroup ? "is-duplicate" : ""}`}
              key={event.filing.key}
            >
              <div className="timeline-marker" />
              <div className="timeline-date">
                <span>Filed</span>
                <strong>{formatDate(event.dateISO)}</strong>
                {event.filing.raw.financial_year && (
                  <small>FY {event.filing.raw.financial_year}</small>
                )}
              </div>
              <div className="timeline-content">
                {termExplanation(event.filing.raw.form) ? (
                  <Term
                    term={event.filing.raw.form}
                    explanation={termExplanation(event.filing.raw.form)!}
                  />
                ) : (
                  <span>{event.filing.raw.form}</span>
                )}
                {duplicateGroup && (
                  <span className="duplicate-badge">
                    Duplicate filing ID {duplicateGroup.id} · {duplicateGroup.records.length} original records preserved
                  </span>
                )}
                <h3>{eventTitle(event)}</h3>
                <p>{eventDetail(event)}</p>
                {timelineIllustration(
                  event.filing.raw.form,
                  event.filing.raw.financial_year,
                ) && (
                  <ContextIllustration
                    variant={timelineIllustration(
                      event.filing.raw.form,
                      event.filing.raw.financial_year,
                    )!}
                    caption="Illustrative concept · not filing-confirmed"
                    compact
                  />
                )}
                {(() => {
                  const explanation = milestoneExplanation(event, story);
                  return (
                    <ul className="milestone-bullets">
                      <span>{explanation.label}</span>
                      <li><b>What happened:</b> {explanation.what}</li>
                      <li><b>Why it matters:</b> {explanation.why}</li>
                      <li><b>What the records confirm:</b> {explanation.confirm}</li>
                    </ul>
                  );
                })()}
                <button
                  type="button"
                  onClick={() =>
                    showEvidence(
                      evidenceKeys,
                      duplicateGroup
                        ? `Duplicate filing ID ${duplicateGroup.id} · both original records`
                        : undefined,
                    )
                  }
                >
                  {duplicateGroup
                    ? `${evidenceLabel(event.filing)} · inspect both records`
                    : evidenceLabel(event.filing)}{" "}
                  <ArrowUpRight size={15} />
                </button>
              </div>
            </article>
            );
          })}
        </div>
        <div className="concept-card">
          <SpriteAnimation variant="factory" className="concept-sprite" />
          <div>
            <span>Illustrative concept</span>
            <h3>Company growth</h3>
            <p>
              This factory sequence illustrates the idea of growth. It is not
              a filing-confirmed factory milestone and does not prove that the
              company owned or operated a factory.
            </p>
          </div>
        </div>
      </Reveal>

      <Reveal as="section" className="section financial-section" id="financials">
        <div className="section-heading">
          <p className="eyebrow">3 · THE FINANCIAL STORY</p>
          <h2>Reported figures, normalized for comparison.</h2>
          <p>
            Revenue and profit are converted to lakhs. The chart uses primary
            accounts filings; missing years remain gaps.
          </p>
        </div>
        <PlainLanguageGuide />
        {lossYears.length > 0 && (
          <div className="loss-years-note">
            <ContextIllustration
              variant="loss"
              caption="Illustrative loss concept · not a filing-confirmed cause"
            />
            <ul className="financial-bullets">
              <li><b>What happened:</b> Primary profit was {lossFilings.map((filing) => `${filing.raw.financial_year} ${formatNumber(filing.accounts?.profitLakhs ?? 0)} lakh`).join(", ")}. FY2023–24 profit was {profit202324 !== undefined ? `${formatNumber(profit202324)} lakh` : "unavailable"}; FY2024–25 profit was {profit202425 !== undefined ? `${formatNumber(profit202425)} lakh` : "unavailable"}.</li>
              <li><b>In simple words:</b> A negative profit is a loss. The supplied primary accounts show losses in {lossYears.join(" and ")}, positive profit in other available years, then a very small profit in FY2023–24 followed by {profit202425 !== undefined ? `${formatNumber(profit202425)} lakh` : "unavailable"} profit in FY2024–25.</li>
              <li><b>Why it matters:</b> Profit shows what remained after reported costs. A loss or sharp change deserves attention before anyone assumes a business reason.</li>
              <li><b>What the records confirm:</b> {lossFilings.map((filing) => filing.raw.id).join(" and ")}, S1239 and S1266 are the relevant primary filings. The records do not explain the causes.</li>
            </ul>
          </div>
        )}
        {story.missingFinancialYears.includes("2020-21") && (
          <div className="missing-year-callout">
            <ContextIllustration
              variant="missing"
              caption="Illustrative missing-record concept"
            />
            <ul className="financial-bullets">
              <li><b>What happened:</b> No Accounts filing for FY 2020–21 appears in the supplied dataset.</li>
              <li><b>Why it matters:</b> The gap means unavailable information, not zero revenue/profit.</li>
              <li><b>What the records confirm:</b> No filing evidence exists for FY 2020–21. This does not prove that no activity occurred.</li>
            </ul>
          </div>
        )}
        <FinancialChart story={story} />
        <div className="concept-card financial-concept">
          <SpriteAnimation variant="financial" className="concept-sprite" />
          <div>
            <span>Illustrative concept</span>
            <h3>Financial progress</h3>
            <p>
              The chart-and-coins sequence illustrates reported financial
              progress. It does not explain the cause of any change.
            </p>
          </div>
        </div>
        {(() => {
          const revenue202223 = story.accountsByYear.find(
            (group) => group.financialYear === "2022-23",
          )?.primary.accounts?.revenueLakhs;
          const revenue202324 = story.accountsByYear.find(
            (group) => group.financialYear === "2023-24",
          )?.primary.accounts?.revenueLakhs;
          const revenue202425 = story.accountsByYear.find(
            (group) => group.financialYear === "2024-25",
          )?.primary.accounts?.revenueLakhs;
          if (
            revenue202223 === undefined ||
            revenue202324 === undefined ||
            revenue202425 === undefined
          ) return null;
          return (
            <div className="financial-narrative">
              <ContextIllustration
                variant="growth"
                caption="Illustrative revenue trend · not a filing-confirmed cause"
              />
              <ul className="financial-bullets">
                <li><b>What happened:</b> Primary revenue changed from {formatNumber(revenue202223)} lakh in FY 2022–23, to {formatNumber(revenue202324)} lakh in FY 2023–24, then to {formatNumber(revenue202425)} lakh in FY 2024–25.</li>
                <li><b>Why it matters:</b> The change is unusually large and should not be presented as normal business growth.</li>
                <li><b>What the records confirm:</b> S1204, S1239 and S1266 report these primary figures. The supplied records do not explain the cause.</li>
              </ul>
            </div>
          );
        })()}
        <div className="financial-summary">
          <div className="financial-stat-card">
            <span>Latest revenue</span>
            <SpriteAnimation variant="financial" staticFrame={1} className="financial-sprite" />
            <p className="sprite-caption">Illustrative chart · reported figures</p>
            <strong>
              {latestRevenue !== undefined ? (
                <CountUp value={latestRevenue} suffix=" lakh" />
              ) : "Not available"}
            </strong>
            <small>{latestYear}</small>
          </div>
          <div className="financial-stat-card">
            <span>Latest profit</span>
            <SpriteAnimation variant="financial" staticFrame={1} className="financial-sprite" />
            <p className="sprite-caption">Illustrative chart · reported figures</p>
            <strong>
              {latestProfit !== undefined ? (
                <CountUp value={latestProfit} suffix=" lakh" />
              ) : "Not available"}
            </strong>
            <small>{latestYear}</small>
          </div>
          <div>
            <span>Available accounts years</span>
            <strong>{story.accountsByYear.length}</strong>
            <small>Missing: {story.missingFinancialYears.join(", ") || "None"}</small>
          </div>
        </div>
        <div className="accounts-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Financial year</th>
                <th>Primary filing</th>
                <th>Revenue · lakh</th>
                <th>Profit · lakh</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {tableRows.map(({ group, financialYear }) => (
                group ? (
                <tr key={group.financialYear}>
                  <td>{group.financialYear}</td>
                  <td>
                    <button type="button" onClick={() => showEvidence([group.primary.key])}>
                      {group.primary.raw.id} <ArrowUpRight size={13} />
                    </button>
                  </td>
                  <td>
                    {group.primary.accounts
                      ? formatNumber(group.primary.accounts.revenueLakhs)
                      : "Unavailable"}
                  </td>
                  <td>
                    {group.primary.accounts
                      ? formatNumber(group.primary.accounts.profitLakhs)
                      : "Unavailable"}
                  </td>
                  <td>{group.isRevised ? "Revised primary" : "Original primary"}</td>
                </tr>
                ) : (
                  <tr key={financialYear} className="missing-row">
                    <td>{financialYear}</td>
                    <td>—</td>
                    <td>—</td>
                    <td>—</td>
                    <td>No accounts record in supplied dataset.</td>
                  </tr>
                )
              ))}
            </tbody>
          </table>
        </div>
        <div className="revised-comparison">
          <h3>Original and revised FY 2021–22 accounts</h3>
          <ContextIllustration
            variant="revision"
            caption="Illustrative document revision · not a filing-confirmed reason"
          />
          <ul className="revised-bullets">
            <li><b>What happened:</b> FY 2021–22 has an original filing and a later filing marked Revised.</li>
            <li><b>Why it matters:</b> The revised filing changes reported revenue and profit, so the primary comparison figure is clearly identified.</li>
            <li><b>What the records confirm:</b> S1166 is original; S1171 is revised. The supplied records do not explain why the figures changed.</li>
          </ul>
          {story.accountsByYear
            .find((group) => group.financialYear === "2021-22")
            ?.filings.map((filing) => (
              <button
                type="button"
                key={filing.key}
                onClick={() => showEvidence([filing.key])}
              >
                <span>{filing.raw.id}</span>
                <strong>{filing.raw.note === "Revised" ? "Revised" : "Original"}</strong>
                <small>
                  {filing.accounts
                    ? `${formatNumber(filing.accounts.revenueLakhs)} lakh revenue · ${formatNumber(filing.accounts.profitLakhs)} lakh profit`
                    : "Revenue and profit unavailable"}
                </small>
                <ArrowUpRight size={16} />
              </button>
            ))}
        </div>
      </Reveal>

      <Reveal as="section" className="section attention-section" id="attention">
        <div className="section-heading">
          <p className="eyebrow">4 · THINGS WORTH NOTICING</p>
          <h2>What deserves your attention?</h2>
          <p>
            These editorial notes separate what the supplied records show from
            what they cannot establish.
          </p>
        </div>
        {revenueInvestigation && (
          <FollowTheClues
            investigation={revenueInvestigation}
            onEvidence={showEvidence}
          />
        )}
        <div className="findings-grid">
          {findingCards.map((card) => (
            <FindingCard
              key={card.title}
              {...card}
              onEvidence={showEvidence}
              visual={card.visual}
            />
          ))}
        </div>
        <EvidenceExplorer
          story={story}
          selectedKeys={selectedKeys}
          onShowAll={() => {
            setSelectedKeys([]);
            setEvidenceShowAll(true);
          }}
          showAll={evidenceShowAll}
          evidenceContext={evidenceContext}
        />
      </Reveal>

      <Reveal as="section" className="section takeaway-section" id="takeaway">
        <div className="section-heading">
          <p className="eyebrow">5 · FINAL BUSINESS TAKEAWAY</p>
          <h2>The story in one minute.</h2>
        </div>
        <div className="takeaway-grid">
          <article>
            <span>What happened</span>
            <ul>
              <li>Incorporation in {incorporationYear}.</li>
              <li>Accounts filings across {story.accountsByYear.length} available financial years.</li>
            </ul>
          </article>
          <article>
            <span>Why it matters</span>
            <ul>
              <li>FY {latestYear} primary revenue: {latestRevenue !== undefined ? `₹${formatCroresFromLakhs(latestRevenue)} crore` : "unavailable"}.</li>
              <li>FY {latestYear} primary profit: {latestProfit !== undefined ? `₹${formatCroresFromLakhs(latestProfit)} crore` : "unavailable"}.</li>
            </ul>
          </article>
          <article>
            <span>What the records confirm</span>
            <ul>
              <li>Duplicate S1081 records.</li>
              <li>Revised FY 2021–22 accounts.</li>
              <li>Missing FY 2020–21 accounts.</li>
              <li>Loan dates out of sequence.</li>
              <li>Unusual revenue changes.</li>
            </ul>
            <div className="takeaway-evidence-links">
              <button
                type="button"
                onClick={() =>
                  showEvidence(
                    story.duplicateGroups
                      .find((group) => group.id === "S1081")
                      ?.records.map((record) => record.key) ?? [],
                  )
                }
              >
                Duplicate S1081 evidence <ArrowUpRight size={14} />
              </button>
              <button
                type="button"
                onClick={() =>
                  showEvidence(
                    story.accountsByYear
                      .find((group) => group.financialYear === "2021-22")
                      ?.filings.map((filing) => filing.key) ?? [],
                  )
                }
              >
                Revised FY 2021–22 evidence <ArrowUpRight size={14} />
              </button>
              <button
                type="button"
                onClick={() =>
                  showEvidence(
                    story.filings
                      .filter(
                        (filing) =>
                          filing.raw.form === "Loan registered" ||
                          filing.raw.form === "Loan repaid",
                      )
                      .map((filing) => filing.key),
                  )
                }
              >
                Loan date evidence <ArrowUpRight size={14} />
              </button>
              <button
                type="button"
                onClick={() =>
                  showEvidence(
                    story.accountsByYear
                      .filter((group) =>
                        ["2022-23", "2023-24", "2024-25"].includes(
                          group.financialYear,
                        ),
                      )
                      .map((group) => group.primary.key),
                  )
                }
              >
                Revenue change evidence <ArrowUpRight size={14} />
              </button>
              <span>No filing evidence exists for missing FY 2020–21.</span>
            </div>
          </article>
          <article>
            <span>What we know and don't know</span>
            <ul>
              <li>No proven business reason for changes.</li>
              <li>No proof of wrongdoing.</li>
              <li>No proof that no activity occurred in a missing year.</li>
            </ul>
          </article>
        </div>
      </Reveal>

      <footer>
        <span>FILESURE STORIES</span>
        <span>Facts from supplied filing records · interpretations clearly labelled</span>
      </footer>
    </main>
  );
}

export default App;
