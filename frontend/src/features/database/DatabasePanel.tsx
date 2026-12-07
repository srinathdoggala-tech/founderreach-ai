import { useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import {
  commitImport,
  createSuppression,
  deleteSuppression,
  downloadStartupsCsv,
  importStartupsCsv,
  previewImport,
} from "../../api/client";

interface DatabasePanelProps {
  suppressions: Array<{ id: string; email: string; reason: string; source: string; created_at: string | null }>;
  audit: Array<{
    id: string;
    event_type: string;
    entity_type: string | null;
    entity_id: string | null;
    actor: string;
    payload: Record<string, unknown> | null;
    created_at: string | null;
  }>;
  providerHealth: Array<{
    id: string;
    provider: string;
    status: string;
    last_checked: string | null;
    error_code: string | null;
    details: string | null;
  }>;
  onRefresh: () => Promise<void>;
  onNotify: (message: string, isError?: boolean) => void;
}

const SAMPLE_FOUNDERS_CSV = "founder_name,email,company_name,sector,stage,city,hiring_status,website_url,hook,tags\n";
const STARTUP_CSV_TEMPLATE = "name,website_url,sector,stage,city,hiring_status,target_roles,tech_stack,summary,founder_name,founder_role,founder_email,founder_email_confidence,founder_linkedin,source_url,source_urls,source_label,industry_tags\n";

export function DatabasePanel({
  suppressions,
  audit,
  providerHealth,
  onRefresh,
  onNotify,
}: DatabasePanelProps) {
  const [subTab, setSubTab] = useState<"startup_catalog" | "import" | "audit" | "suppressions" | "health">("startup_catalog");
  const [format, setFormat] = useState("csv");
  const [filename, setFilename] = useState("founders_import.csv");
  const [content, setContent] = useState("");
  const [previewData, setPreviewData] = useState<{
    batch_id_temp: string;
    rows: Array<{ row_num: number; email: string; status: string; reason: string | null }>;
    summary: Record<string, number>;
  } | null>(null);
  const [supEmail, setSupEmail] = useState("");
  const [supReason, setSupReason] = useState("manual_opt_out");
  const [auditFilter, setAuditFilter] = useState("");
  const [startupCsv, setStartupCsv] = useState<File | null>(null);
  const [startupBusy, setStartupBusy] = useState(false);

  const handleStartupImport = async () => {
    if (!startupCsv) return;
    setStartupBusy(true);
    try {
      const result = await importStartupsCsv(startupCsv);
      await onRefresh();
      setStartupCsv(null);
      onNotify(`Startup CSV import: ${result.added} added, ${result.skipped} skipped.`);
    } catch (error) {
      onNotify(error instanceof Error ? error.message : "Startup CSV import failed", true);
    } finally { setStartupBusy(false); }
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFilename(file.name);
    if (file.name.endsWith(".txt")) setFormat("txt");
    else setFormat("csv");
    file.text().then((text) => setContent(text));
  };

  const handlePreview = async () => {
    if (!content.trim()) {
      onNotify("Paste CSV rows or load the sample template first.", true);
      return;
    }
    try {
      const res = await previewImport({ format, filename, content });
      setPreviewData(res);
      onNotify(`Preview ready: ${res.summary.accepted} accepted, ${res.summary.duplicate} duplicate.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Preview failed", true);
    }
  };

  const handleCommit = async () => {
    if (!previewData?.batch_id_temp) return;
    try {
      const res = await commitImport({ batch_id_temp: previewData.batch_id_temp });
      setPreviewData(null);
      setContent("");
      await onRefresh();
      onNotify(`Imported ${res.summary.accepted || 0} founder contacts cleanly into SQLite.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Commit failed", true);
    }
  };

  const handleDownloadSample = () => {
    const blob = new Blob([SAMPLE_FOUNDERS_CSV], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "founders_import_template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAddSuppression = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await createSuppression({ email: supEmail, reason: supReason });
      setSupEmail("");
      await onRefresh();
      onNotify("Added email to Suppression List.");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to add suppression", true);
    }
  };

  const filteredAudit = audit.filter((a) =>
    !auditFilter.trim()
      ? true
      : a.event_type.toLowerCase().includes(auditFilter.trim().toLowerCase()) ||
        JSON.stringify(a.payload || {}).toLowerCase().includes(auditFilter.trim().toLowerCase()),
  );

  return (
    <div className="fr-stack">
      <div className="fr-subtabs">
        <button type="button" className={`fr-subtab ${subTab === "startup_catalog" ? "active" : ""}`} onClick={() => setSubTab("startup_catalog")}>
          Startup Database
        </button>
        <button type="button" className={`fr-subtab ${subTab === "import" ? "active" : ""}`} onClick={() => setSubTab("import")}>
          CSV Import &amp; Templates
        </button>
        <button type="button" className={`fr-subtab ${subTab === "audit" ? "active" : ""}`} onClick={() => setSubTab("audit")}>
          Audit Logs ({audit.length})
        </button>
        <button type="button" className={`fr-subtab ${subTab === "suppressions" ? "active" : ""}`} onClick={() => setSubTab("suppressions")}>
          Suppressions ({suppressions.length})
        </button>
        <button type="button" className={`fr-subtab ${subTab === "health" ? "active" : ""}`} onClick={() => setSubTab("health")}>
          Health &amp; Errors ({providerHealth.length})
        </button>
      </div>

      {subTab === "startup_catalog" && (
        <section className="fr-card">
          <div className="fr-card-header">
            <div><h3 className="fr-card-title">Startup Database CSV</h3><p className="fr-card-sub">Import and export startup research records. Include a source URL; unknown founder fields can remain blank. Email confidence values: publicly_published, independently_verified, inferred_unverified, unknown.</p></div>
            <div className="fr-row">
              <button type="button" className="fr-btn fr-btn-sm" onClick={() => {
                const url = URL.createObjectURL(new Blob([STARTUP_CSV_TEMPLATE], { type: "text/csv;charset=utf-8" }));
                const link = document.createElement("a"); link.href = url; link.download = "founderreach-startups-template.csv"; link.click(); URL.revokeObjectURL(url);
              }}>Download Template</button>
              <button type="button" className="fr-btn fr-btn-soft fr-btn-sm" onClick={() => void downloadStartupsCsv().catch((error) => onNotify(error instanceof Error ? error.message : "CSV export failed", true))}>Export CSV</button>
            </div>
          </div>
          <div className="fr-row">
            <input type="file" accept=".csv,text/csv" onChange={(event) => setStartupCsv(event.target.files?.[0] || null)} />
            <button type="button" className="fr-btn fr-btn-primary" disabled={!startupCsv || startupBusy} onClick={() => void handleStartupImport()}>{startupBusy ? "Importing…" : "Import Startup CSV"}</button>
          </div>
          <p className="fr-card-sub" style={{ marginTop: 12 }}>CSV list fields use the pipe separator, for example <code>Python|PostgreSQL</code>. Duplicate startup names are skipped.</p>
        </section>
      )}

      {subTab === "import" && (
        <div className="fr-stack">
          <section className="fr-card">
            <div className="fr-card-header">
              <div>
                <h3 className="fr-card-title">Bulk Founder CSV Import</h3>
                <p className="fr-card-sub">
                  Supports aliases (`founder_name`, `company_name`, `sector`, `hook`) and preserves extra columns (`stage`, `city`, `hiring_status`) in custom metadata for `{"{{token}}"}` templates.
                </p>
              </div>
              <div className="fr-row">
                <button
                  type="button"
                  className="fr-btn fr-btn-sm fr-btn-soft"
                  onClick={() => {
                    setFormat("csv");
                    setFilename("founders_import_template.csv");
                    setContent(SAMPLE_FOUNDERS_CSV);
                  }}
                >
                  Paste Sample Founder CSV
                </button>
                <button type="button" className="fr-btn fr-btn-sm" onClick={handleDownloadSample}>
                  Download CSV Template
                </button>
              </div>
            </div>

            <div className="fr-row" style={{ marginBottom: 12 }}>
              <input type="file" accept=".csv,.txt" onChange={handleFileUpload} />
              <select className="fr-select" style={{ maxWidth: 160 }} value={format} onChange={(e) => setFormat(e.target.value)}>
                <option value="csv">CSV</option>
                <option value="txt">Email List (.txt)</option>
              </select>
              <input className="fr-input" style={{ maxWidth: 240 }} value={filename} onChange={(e) => setFilename(e.target.value)} />
            </div>

            <textarea
              className="fr-textarea"
              style={{ minHeight: 150, fontFamily: "ui-monospace, SFMono-Regular, monospace", fontSize: 12.5 }}
              placeholder="Paste CSV content with headers (founder_name,email,company_name,sector,stage,city,hook,tags)..."
              value={content}
              onChange={(e) => setContent(e.target.value)}
            />

            <div className="fr-row" style={{ marginTop: 12 }}>
              <button type="button" className="fr-btn fr-btn-primary" onClick={handlePreview}>
                Preview Import Validation
              </button>
              {previewData && previewData.summary.accepted + (previewData.summary.restored || 0) > 0 && (
                <button type="button" className="fr-btn fr-btn-soft" onClick={handleCommit}>
                  Commit Accepted Rows ({previewData.summary.accepted + (previewData.summary.restored || 0)})
                </button>
              )}
            </div>
          </section>

          {previewData && (
            <section className="fr-card">
              <div className="fr-between" style={{ marginBottom: 10 }}>
                <h3 className="fr-card-title">Validation Preview</h3>
                <div className="fr-row">
                  <span className="fr-pill fr-pill-green">Accepted: {previewData.summary.accepted}</span>
                  <span className="fr-pill fr-pill-amber">Duplicate: {previewData.summary.duplicate}</span>
                  <span className="fr-pill fr-pill-rose">Rejected: {previewData.summary.rejected}</span>
                </div>
              </div>
              <div className="fr-table-wrap">
                <table className="fr-table">
                  <thead>
                    <tr>
                      <th>Row</th>
                      <th>Email</th>
                      <th>Status</th>
                      <th>Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {previewData.rows.map((r) => (
                      <tr key={r.row_num}>
                        <td>#{r.row_num}</td>
                        <td>{r.email}</td>
                        <td><span className="fr-pill">{r.status}</span></td>
                        <td>{r.reason || "Ready to import"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}

      {subTab === "audit" && (
        <section className="fr-card">
          <div className="fr-card-header">
            <div>
              <h3 className="fr-card-title">Security &amp; Workflow Audit Trail</h3>
              <p className="fr-card-sub">Every mutation, import, policy check, test-send, and reply is audited cleanly without exposing secrets.</p>
            </div>
            <input
              className="fr-input"
              style={{ maxWidth: 260 }}
              placeholder="Filter audit event types..."
              value={auditFilter}
              onChange={(e) => setAuditFilter(e.target.value)}
            />
          </div>
          <div className="fr-table-wrap">
            <table className="fr-table">
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Entity</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {filteredAudit.map((ev) => (
                  <tr key={ev.id}>
                    <td><span className="fr-pill fr-pill-violet">{ev.event_type}</span></td>
                    <td>{ev.entity_type || "system"}</td>
                    <td style={{ fontSize: 12, color: "var(--fr-text-secondary)" }}>
                      {ev.payload ? JSON.stringify(ev.payload) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {subTab === "suppressions" && (
        <div className="fr-stack">
          <section className="fr-card">
            <h3 className="fr-card-title" style={{ marginBottom: 10 }}>Do-Not-Contact Suppression List</h3>
            <form className="fr-grid-3" onSubmit={handleAddSuppression}>
              <input className="fr-input" required placeholder="Founder or domain email" value={supEmail} onChange={(e) => setSupEmail(e.target.value)} />
              <input className="fr-input" placeholder="Reason" value={supReason} onChange={(e) => setSupReason(e.target.value)} />
              <button type="submit" className="fr-btn fr-btn-primary">Add to Suppressions</button>
            </form>
          </section>

          <section className="fr-card fr-table-wrap">
            <table className="fr-table">
              <thead>
                <tr>
                  <th>Email</th>
                  <th>Reason</th>
                  <th>Source</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {suppressions.map((s) => (
                  <tr key={s.id}>
                    <td>{s.email}</td>
                    <td>{s.reason}</td>
                    <td><span className="fr-pill">{s.source}</span></td>
                    <td>
                      <button
                        type="button"
                        className="fr-btn fr-btn-sm fr-btn-danger"
                        onClick={async () => {
                          await deleteSuppression(s.id);
                          await onRefresh();
                        }}
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}

      {subTab === "health" && (
        <section className="fr-card">
          <h3 className="fr-card-title" style={{ marginBottom: 12 }}>Transport &amp; Provider Health</h3>
          {providerHealth.length === 0 ? (
            <div className="fr-empty">
              <h4>All systems healthy (Local / Test-Only)</h4>
              <p>No external provider failures have been recorded.</p>
            </div>
          ) : (
            <div className="fr-table-wrap">
              <table className="fr-table">
                <thead>
                  <tr>
                    <th>Provider</th>
                    <th>Status</th>
                    <th>Error Code</th>
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {providerHealth.map((h) => (
                    <tr key={h.id}>
                      <td><strong>{h.provider}</strong></td>
                      <td><span className={`fr-pill ${h.status === "failed" ? "fr-pill-rose" : "fr-pill-green"}`}>{h.status}</span></td>
                      <td>{h.error_code || "—"}</td>
                      <td>{h.details || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
