import { useEffect, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import {
  createStartup,
  deleteStartup,
  downloadStartupsCsv,
  importStartupsCsv,
  recomputeMatches,
  seedStartups,
} from "../../api/client";
import type { NavTabId, StartupItem } from "../../api/types";

interface DiscoverStartupsPanelProps {
  startups: StartupItem[];
  onRefresh: () => Promise<void>;
  onNavigate: (tab: NavTabId) => void;
  onNotify: (message: string, isError?: boolean) => void;
}

const PAGE_SIZE = 12;

export function DiscoverStartupsPanel({
  startups,
  onRefresh,
  onNavigate,
  onNotify,
}: DiscoverStartupsPanelProps) {
  const [query, setQuery] = useState("");
  const [sectorFilter, setSectorFilter] = useState("");
  const [stageFilter, setStageFilter] = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const [hiringFilter, setHiringFilter] = useState("");
  const [sortBy, setSortBy] = useState<"name" | "city" | "sector" | "stage">("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [showAddForm, setShowAddForm] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [sector, setSector] = useState("SaaS & Workflow");
  const [stage, setStage] = useState("Seed");
  const [city, setCity] = useState("Bengaluru");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [founderName, setFounderName] = useState("");
  const [founderRole, setFounderRole] = useState("Co-Founder & CEO");
  const [founderLinkedin, setFounderLinkedin] = useState("");
  const [techStack, setTechStack] = useState("");
  const [targetRoles, setTargetRoles] = useState("");
  const [hook, setHook] = useState("");
  const [summary, setSummary] = useState("");

  useEffect(() => {
    setPage(1);
  }, [query, sectorFilter, stageFilter, cityFilter, hiringFilter, sortBy, sortDir]);

  const sectors = Array.from(new Set(startups.map((s) => s.sector).filter(Boolean))).sort();
  const stages = Array.from(new Set(startups.map((s) => s.stage).filter(Boolean))).sort();
  const cities = Array.from(new Set(startups.map((s) => s.city).filter(Boolean))).sort();

  const filtered = startups
    .filter((s) => {
      if (sectorFilter && s.sector !== sectorFilter) return false;
      if (stageFilter && s.stage !== stageFilter) return false;
      if (cityFilter && s.city !== cityFilter) return false;
      if (hiringFilter && s.hiring_status !== hiringFilter) return false;
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        const hay = [
          s.name,
          s.founder_name,
          s.sector,
          s.city,
          s.summary,
          s.hook,
          s.tech_stack.join(" "),
          s.target_roles.join(" "),
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const av = String(a[sortBy] || "").toLowerCase();
      const bv = String(b[sortBy] || "").toLowerCase();
      return sortDir === "asc" ? av.localeCompare(bv) : bv.localeCompare(av);
    });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const handleSeed = async () => {
    setBusyId("seed");
    try {
      const res = await seedStartups();
      await recomputeMatches();
      await onRefresh();
      onNotify(`Loaded ${res.added} startups and ${res.founders_added ?? 0} sourced founders (${res.total} total), then scored matches.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to load startups", true);
    } finally {
      setBusyId(null);
    }
  };

  const handleCsvUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusyId("csv");
    try {
      const res = await importStartupsCsv(file);
      await recomputeMatches();
      await onRefresh();
      onNotify(`Startup CSV imported: ${res.added} added, ${res.skipped} skipped.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "CSV import failed", true);
    } finally {
      setBusyId(null);
    }
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setBusyId("create");
    try {
      await createStartup({
        name,
        sector,
        stage,
        city,
        website_url: websiteUrl,
        founder_name: founderName,
        founder_role: founderRole,
        founder_linkedin: founderLinkedin,
        founder_email: null,
        founder_email_confidence: "unknown",
        tech_stack: techStack.split(",").map((t) => t.trim()).filter(Boolean),
        target_roles: targetRoles.split(",").map((r) => r.trim()).filter(Boolean),
        hook,
        summary,
        source_url: sourceUrl,
        source_urls: sourceUrl ? [sourceUrl] : [],
        source_label: "Manually sourced",
      });
      await recomputeMatches();
      await onRefresh();
      setShowAddForm(false);
      setName("");
      setWebsiteUrl("");
      setSourceUrl("");
      setFounderName("");
      setFounderLinkedin("");
      setHook("");
      setSummary("");
      onNotify("Startup added cleanly and scored against your student profile.");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to add startup", true);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (startup: StartupItem) => {
    setBusyId(startup.id);
    try {
      await deleteStartup(startup.id);
      await onRefresh();
      onNotify(`Removed ${startup.name} from discovery catalog.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Delete failed", true);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="fr-stack">
      <section className="fr-card">
        <div className="fr-card-header">
          <div>
            <h3 className="fr-card-title">Indian Startup &amp; Founder Directory</h3>
            <p className="fr-card-sub">
              Source-linked company research records. Founder names and contact details stay unknown until verified.
            </p>
          </div>
          <div className="fr-row">
            <label className="fr-btn fr-btn-sm" style={{ cursor: "pointer" }}>
              {busyId === "csv" ? "Importing..." : "Import CSV"}
              <input type="file" accept=".csv,text/csv" style={{ display: "none" }} onChange={handleCsvUpload} disabled={busyId === "csv"} />
            </label>
            <button
              type="button"
              className="fr-btn fr-btn-sm"
              onClick={() => void downloadStartupsCsv().catch((err) => onNotify(err instanceof Error ? err.message : "CSV export failed", true))}
            >
              Export CSV
            </button>
            <button
              type="button"
              className="fr-btn fr-btn-soft fr-btn-sm"
              onClick={handleSeed}
              disabled={busyId === "seed"}
            >
              {busyId === "seed" ? "Loading..." : "Seed Curated Startups (34)"}
            </button>
            <button
              type="button"
              className="fr-btn fr-btn-primary fr-btn-sm"
              onClick={() => setShowAddForm((prev) => !prev)}
            >
              {showAddForm ? "Close Form" : "+ Add Custom Startup"}
            </button>
          </div>
        </div>

        <div className="fr-grid-3" style={{ gridTemplateColumns: "2fr 1fr 1fr 1fr 1fr" }}>
          <input
            className="fr-input"
            placeholder="Search startup, founder, stack (e.g. FastAPI, Fintech)..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select className="fr-select" value={sectorFilter} onChange={(e) => setSectorFilter(e.target.value)}>
            <option value="">All Sectors</option>
            {sectors.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <select className="fr-select" value={stageFilter} onChange={(e) => setStageFilter(e.target.value)}>
            <option value="">All Stages</option>
            {stages.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <select className="fr-select" value={cityFilter} onChange={(e) => setCityFilter(e.target.value)}>
            <option value="">All Hubs</option>
            {cities.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select className="fr-select" value={hiringFilter} onChange={(e) => setHiringFilter(e.target.value)}>
            <option value="">All Hiring States</option>
            <option value="Actively Hiring Interns">Actively Hiring Interns</option>
            <option value="Open to Cold Outreach">Open to Cold Outreach</option>
          </select>
        </div>
        <div className="fr-between" style={{ marginTop: 10 }}>
          <div className="fr-row" style={{ gap: 8 }}>
            <span className="fr-card-sub">Sort by:</span>
            <select className="fr-select" style={{ width: 140 }} value={sortBy} onChange={(e) => setSortBy(e.target.value as "name" | "city" | "sector" | "stage")}>
              <option value="name">Name</option>
              <option value="city">City</option>
              <option value="sector">Industry / Sector</option>
              <option value="stage">Stage</option>
            </select>
            <select className="fr-select" style={{ width: 120 }} value={sortDir} onChange={(e) => setSortDir(e.target.value as "asc" | "desc")}>
              <option value="asc">A → Z</option>
              <option value="desc">Z → A</option>
            </select>
          </div>
          <span className="fr-pill">{filtered.length} matching startups</span>
        </div>
      </section>

      {showAddForm && (
        <section className="fr-card">
          <h3 className="fr-card-title" style={{ marginBottom: 12 }}>Add Startup Record</h3>
          <form className="fr-stack" onSubmit={handleCreate}>
            <div className="fr-grid-3">
              <label className="fr-field">
                <span className="fr-label">Startup Name *</span>
                <input className="fr-input" required value={name} onChange={(e) => setName(e.target.value)} />
              </label>
              <label className="fr-field">
                <span className="fr-label">Sector</span>
                <input className="fr-input" value={sector} onChange={(e) => setSector(e.target.value)} />
              </label>
              <label className="fr-field">
                <span className="fr-label">Stage</span>
                <select className="fr-select" value={stage} onChange={(e) => setStage(e.target.value)}>
                  {["Pre-Seed", "Seed", "Series A", "Series B", "Series C", "Series D+", "Public"].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label className="fr-field">
                <span className="fr-label">City</span>
                <input className="fr-input" value={city} onChange={(e) => setCity(e.target.value)} />
              </label>
              <label className="fr-field">
                <span className="fr-label">Founder Full Name (optional, sourced only)</span>
                <input className="fr-input" value={founderName} onChange={(e) => setFounderName(e.target.value)} placeholder="Leave blank if unknown" />
              </label>
              <label className="fr-field">
                <span className="fr-label">Founder Role</span>
                <input className="fr-input" value={founderRole} onChange={(e) => setFounderRole(e.target.value)} />
              </label>
              <label className="fr-field">
                <span className="fr-label">Tech Stack (comma-separated)</span>
                <input className="fr-input" value={techStack} onChange={(e) => setTechStack(e.target.value)} />
              </label>
              <label className="fr-field">
                <span className="fr-label">Target Roles (comma-separated)</span>
                <input className="fr-input" value={targetRoles} onChange={(e) => setTargetRoles(e.target.value)} />
              </label>
              <label className="fr-field">
                <span className="fr-label">Founder Public LinkedIn (optional)</span>
                <input className="fr-input" value={founderLinkedin} onChange={(e) => setFounderLinkedin(e.target.value)} placeholder="https://linkedin.com/in/..." />
              </label>
            </div>
            <div className="fr-grid-3">
              <label className="fr-field">
                <span className="fr-label">Website URL</span>
                <input className="fr-input" type="url" value={websiteUrl} onChange={(e) => setWebsiteUrl(e.target.value)} placeholder="https://..." />
              </label>
              <label className="fr-field">
                <span className="fr-label">Public Source URL *</span>
                <input className="fr-input" type="url" required value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://... (official or accelerator profile)" />
              </label>
              <label className="fr-field">
                <span className="fr-label">Personalization Hook (recent launch/milestone)</span>
                <input className="fr-input" value={hook} onChange={(e) => setHook(e.target.value)} />
              </label>
            </div>
            <label className="fr-field">
              <span className="fr-label">Product Summary</span>
              <textarea className="fr-textarea" value={summary} onChange={(e) => setSummary(e.target.value)} />
            </label>
            <div className="fr-row">
              <button type="submit" className="fr-btn fr-btn-primary" disabled={busyId === "create"}>
                Save Startup &amp; Score Match
              </button>
              <button type="button" className="fr-btn" onClick={() => setShowAddForm(false)}>
                Cancel
              </button>
            </div>
          </form>
        </section>
      )}

      {filtered.length === 0 ? (
        <div className="fr-empty">
          <h4>{startups.length === 0 ? "No startups loaded yet" : "No startups match current filters"}</h4>
          <p>
            {startups.length === 0
            ? "Load source-linked company records from the public Y Combinator India directory. Founder details are added only when sourced."
              : "Try clearing one of your sector, city, stage, or search filters."}
          </p>
          {startups.length === 0 && (
            <button type="button" className="fr-btn fr-btn-primary" onClick={handleSeed}>
              Load Curated Indian Startups
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="fr-grid-2">
            {paginated.map((s) => (
            <article key={s.id} className="fr-card" style={{ marginTop: 0 }}>
              <div className="fr-between">
                <div>
                  <h4 style={{ margin: 0, fontSize: 15 }}>{s.name}</h4>
                  <div style={{ fontSize: 12.5, color: "var(--fr-text-muted)", marginTop: 2 }}>
                    {s.founder_name || "Founder details not yet sourced"}{s.founder_email ? ` · ${s.founder_email_confidence.replace(/_/g, " ")}` : " · Email unknown"}
                  </div>
                </div>
                <div className="fr-row" style={{ gap: 6 }}>
                  <span className="fr-pill fr-pill-violet">{s.sector}</span>
                  <span className="fr-pill">{s.stage}</span>
                  <span className="fr-pill">{s.city}</span>
                </div>
              </div>

              <p style={{ fontSize: 13, lineHeight: 1.5, color: "var(--fr-text-secondary)", margin: "10px 0 8px" }}>
                {s.summary || "No summary provided."}
              </p>

              {s.hook && (
                <div
                  style={{
                    fontSize: 12.5,
                    padding: "7px 10px",
                    borderRadius: 8,
                    background: "var(--fr-canvas)",
                    border: "1px solid var(--fr-border)",
                    marginBottom: 10,
                  }}
                >
                  <strong>Outreach Hook:</strong> {s.hook}
                </div>
              )}

              <div className="fr-row" style={{ gap: 6, marginBottom: 12 }}>
                <span className={`fr-pill ${s.hiring_status.includes("Actively") ? "fr-pill-green" : "fr-pill-blue"}`}>
                  {s.hiring_status}
                </span>
                {s.tech_stack.slice(0, 5).map((tech) => (
                  <span key={tech} className="fr-pill">{tech}</span>
                ))}
              </div>

              <div className="fr-between">
                <div style={{ fontSize: 12, color: "var(--fr-text-muted)" }}>
                  Roles: {s.target_roles.join(", ") || "General"}
                </div>
                <div className="fr-row" style={{ gap: 6 }}>
                  {s.source_url && <a className="fr-btn fr-btn-sm" href={s.source_url} target="_blank" rel="noreferrer">Open Source</a>}
                  <button type="button" className="fr-btn fr-btn-primary fr-btn-sm" onClick={() => onNavigate("founders")}>Founder Profiles</button>
                  <button
                    type="button"
                    className="fr-btn fr-btn-danger fr-btn-sm"
                    onClick={() => handleDelete(s)}
                    disabled={busyId === s.id}
                  >
                    Remove
                  </button>
                </div>
              </div>
            </article>
          ))}
          </div>
          {totalPages > 1 && (
            <div className="fr-card fr-between" style={{ padding: "12px 16px" }}>
              <span className="fr-card-sub">
                Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filtered.length)} of {filtered.length} startups
              </span>
              <div className="fr-row" style={{ gap: 8 }}>
                <button type="button" className="fr-btn fr-btn-sm" disabled={safePage <= 1} onClick={() => setPage(safePage - 1)}>
                  Previous
                </button>
                <span className="fr-pill">Page {safePage} / {totalPages}</span>
                <button type="button" className="fr-btn fr-btn-sm" disabled={safePage >= totalPages} onClick={() => setPage(safePage + 1)}>
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
