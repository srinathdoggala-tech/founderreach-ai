import { useMemo, useState } from "react";
import { createDraftFromMatch, createFounder, patchFounder } from "../../api/client";
import type { FounderItem, StartupItem } from "../../api/types";

interface Props {
  founders: FounderItem[];
  startups: StartupItem[];
  onRefresh: () => Promise<void>;
  onOpenDraftInStudio?: (draftId: string) => void;
  onNotify: (message: string, isError?: boolean) => void;
}

const EMAIL_CONFIDENCE = [
  ["publicly_published", "Publicly published"],
  ["independently_verified", "Independently verified"],
  ["inferred_unverified", "Inferred / unverified"],
  ["unknown", "Unknown"],
];

function confidenceBadgeClass(confidence: string): string {
  if (confidence === "publicly_published" || confidence === "independently_verified") return "fr-pill-green";
  if (confidence === "inferred_unverified") return "fr-pill-amber";
  return "";
}

export function FounderProfilesPanel({ founders, startups, onRefresh, onOpenDraftInStudio, onNotify }: Props) {
  const [query, setQuery] = useState("");
  const [confidenceFilter, setConfidenceFilter] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState(false);
  const [startupId, setStartupId] = useState(startups[0]?.id || "");
  const [name, setName] = useState("");
  const [role, setRole] = useState("Founder");
  const [background, setBackground] = useState("");
  const [profileUrl, setProfileUrl] = useState("");
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [email, setEmail] = useState("");
  const [emailConfidence, setEmailConfidence] = useState("unknown");
  const [emailSourceUrl, setEmailSourceUrl] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [editName, setEditName] = useState("");
  const [editRole, setEditRole] = useState("");
  const [editBackground, setEditBackground] = useState("");
  const [editExperienceText, setEditExperienceText] = useState("");
  const [editLinkedinUrl, setEditLinkedinUrl] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editConfidence, setEditConfidence] = useState("unknown");
  const [editEmailSourceUrl, setEditEmailSourceUrl] = useState("");
  const [editSource, setEditSource] = useState("");

  const filtered = useMemo(() => founders.filter((founder) => {
    if (confidenceFilter && founder.email_confidence !== confidenceFilter) return false;
    if (!query.trim()) return true;
    const startup = founder.startup || startups.find((item) => item.id === founder.startup_id);
    return [founder.full_name, founder.role, startup?.name || "", founder.background]
      .join(" ").toLowerCase().includes(query.trim().toLowerCase());
  }), [founders, startups, query, confidenceFilter]);
  const selected = founders.find((founder) => founder.id === selectedId) || filtered[0] || null;
  const selectedStartup = selected ? (selected.startup || startups.find((item) => item.id === selected.startup_id) || null) : null;

  const choose = (founder: FounderItem) => {
    setSelectedId(founder.id);
    setEditing(false);
    setEditName(founder.full_name);
    setEditRole(founder.role);
    setEditBackground(founder.background);
    setEditExperienceText((founder.experience || []).join("\n"));
    setEditLinkedinUrl(founder.linkedin_url || "");
    setEditEmail(founder.email || "");
    setEditConfidence(founder.email_confidence);
    setEditEmailSourceUrl(founder.email_source_url || "");
    setEditSource(founder.source_url);
  };

  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!startupId) { onNotify("Add a startup record before creating its founder profile.", true); return; }
    setBusy(true);
    try {
      await createFounder(startupId, {
        full_name: name,
        role,
        background,
        profile_url: profileUrl || null,
        linkedin_url: linkedinUrl || null,
        email: email || null,
        email_confidence: email ? emailConfidence : "unknown",
        email_source_url: email ? emailSourceUrl || null : null,
        source_url: sourceUrl,
        source_urls: [sourceUrl],
      });
      await onRefresh();
      setShowCreate(false);
      setName(""); setBackground(""); setProfileUrl(""); setLinkedinUrl(""); setEmail(""); setEmailSourceUrl(""); setSourceUrl("");
      onNotify("Sourced founder profile saved. Email verification status is recorded separately.");
    } catch (error) {
      onNotify(error instanceof Error ? error.message : "Could not save founder profile", true);
    } finally { setBusy(false); }
  };

  const save = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      await patchFounder(selected.id, {
        full_name: editName,
        role: editRole,
        background: editBackground,
        experience: editExperienceText.split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
        linkedin_url: editLinkedinUrl.trim() || null,
        email: editEmail || null,
        email_confidence: editEmail ? editConfidence : "unknown",
        email_source_url: editEmail ? editEmailSourceUrl.trim() || null : null,
        source_url: editSource,
        source_urls: editSource ? [editSource] : [],
      });
      await onRefresh();
      setEditing(false);
      onNotify("Founder record updated.");
    } catch (error) {
      onNotify(error instanceof Error ? error.message : "Could not update founder", true);
    } finally { setBusy(false); }
  };

  const draftFromProfile = async () => {
    if (!selected?.match?.id) return;
    setBusy(true);
    try {
      const res = await createDraftFromMatch(selected.match.id);
      await onRefresh();
      onNotify("Saved a fact-grounded draft from this founder profile.");
      onOpenDraftInStudio?.(res.draft.id);
    } catch (error) {
      onNotify(error instanceof Error ? error.message : "Could not create draft", true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fr-stack">
      <section className="fr-card">
        <div className="fr-card-header">
          <div>
            <h3 className="fr-card-title">Founder Profiles</h3>
            <p className="fr-card-sub">Research records linked to startups, with source URLs and explicit email confidence. These records are not send contacts.</p>
          </div>
          <button type="button" className="fr-btn fr-btn-primary fr-btn-sm" onClick={() => setShowCreate((value) => !value)} disabled={!startups.length}>
            {showCreate ? "Close Form" : "+ Add Founder"}
          </button>
        </div>
        <div className="fr-row">
          <input className="fr-input" style={{ flex: 1, minWidth: 220 }} placeholder="Search founder, startup, or background" value={query} onChange={(event) => setQuery(event.target.value)} />
          <select className="fr-select" style={{ maxWidth: 230 }} value={confidenceFilter} onChange={(event) => setConfidenceFilter(event.target.value)}>
            <option value="">All email confidence statuses</option>
            {EMAIL_CONFIDENCE.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
      </section>

      {showCreate && (
        <section className="fr-card">
          <h4 style={{ marginTop: 0 }}>Add a founder with a source</h4>
          <form className="fr-stack" onSubmit={create}>
            <div className="fr-grid-3">
              <label className="fr-field"><span className="fr-label">Startup *</span><select className="fr-select" value={startupId} onChange={(event) => setStartupId(event.target.value)}>{startups.map((startup) => <option key={startup.id} value={startup.id}>{startup.name}</option>)}</select></label>
              <label className="fr-field"><span className="fr-label">Full name *</span><input className="fr-input" required value={name} onChange={(event) => setName(event.target.value)} /></label>
              <label className="fr-field"><span className="fr-label">Designation</span><input className="fr-input" value={role} onChange={(event) => setRole(event.target.value)} /></label>
              <label className="fr-field"><span className="fr-label">Public profile URL</span><input className="fr-input" value={profileUrl} onChange={(event) => setProfileUrl(event.target.value)} /></label>
              <label className="fr-field"><span className="fr-label">LinkedIn URL</span><input className="fr-input" value={linkedinUrl} onChange={(event) => setLinkedinUrl(event.target.value)} /></label>
              <label className="fr-field"><span className="fr-label">Email (optional)</span><input className="fr-input" type="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
              <label className="fr-field"><span className="fr-label">Email confidence</span><select className="fr-select" value={emailConfidence} onChange={(event) => setEmailConfidence(event.target.value)}>{EMAIL_CONFIDENCE.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
              <label className="fr-field"><span className="fr-label">Email source URL</span><input className="fr-input" value={emailSourceUrl} onChange={(event) => setEmailSourceUrl(event.target.value)} /></label>
              <label className="fr-field"><span className="fr-label">Founder source URL *</span><input className="fr-input" type="url" required value={sourceUrl} onChange={(event) => setSourceUrl(event.target.value)} /></label>
            </div>
            <label className="fr-field"><span className="fr-label">Background and experience notes</span><textarea className="fr-textarea" value={background} onChange={(event) => setBackground(event.target.value)} /></label>
            <button type="submit" className="fr-btn fr-btn-primary" disabled={busy}>{busy ? "Saving…" : "Save Founder Profile"}</button>
          </form>
        </section>
      )}

      {filtered.length === 0 ? (
        <div className="fr-empty"><h4>No sourced founder profiles yet</h4><p>Open a startup source and add a founder only when the name and profile are publicly established.</p></div>
      ) : (
        <div className="fr-grid-2" style={{ gridTemplateColumns: "0.9fr 1.3fr", alignItems: "start" }}>
          <section className="fr-card fr-stack" style={{ marginTop: 0 }}>
            {filtered.map((founder) => {
              const startup = startups.find((item) => item.id === founder.startup_id);
              return <button key={founder.id} type="button" className={`fr-btn ${selected?.id === founder.id ? "fr-btn-primary" : ""}`} style={{ justifyContent: "space-between", textAlign: "left" }} onClick={() => choose(founder)}>
                <span><strong>{founder.full_name}</strong><br /><small>{startup?.name || "Unknown startup"} · {founder.role}</small></span>
                <span className="fr-pill">{founder.email_confidence.replace(/_/g, " ")}</span>
              </button>;
            })}
          </section>
          {selected && (
            <section className="fr-card fr-stack" style={{ marginTop: 0 }}>
              <div className="fr-between" style={{ alignItems: "flex-start" }}>
                <div>
                  <h4 style={{ margin: 0, fontSize: 17 }}>{selected.full_name}</h4>
                  <div className="fr-card-sub" style={{ marginTop: 2 }}>
                    {selected.role} · <strong>{selectedStartup?.name || "Unknown startup"}</strong>
                  </div>
                </div>
                <div className="fr-row" style={{ gap: 8 }}>
                  <span className={`fr-pill ${confidenceBadgeClass(selected.email_confidence)}`}>
                    {selected.email_confidence.replace(/_/g, " ")}
                  </span>
                  <button
                    type="button"
                    className="fr-btn fr-btn-sm"
                    onClick={() => {
                      if (!editing) choose(selected);
                      setEditing((v) => !v);
                    }}
                  >
                    {editing ? "View Profile" : "Edit Record"}
                  </button>
                </div>
              </div>

              {editing ? (
                <div className="fr-stack">
                  <div className="fr-grid-2">
                    <label className="fr-field"><span className="fr-label">Full name</span><input className="fr-input" value={editName} onChange={(event) => setEditName(event.target.value)} /></label>
                    <label className="fr-field"><span className="fr-label">Designation</span><input className="fr-input" value={editRole} onChange={(event) => setEditRole(event.target.value)} /></label>
                    <label className="fr-field"><span className="fr-label">Email (optional)</span><input className="fr-input" type="email" value={editEmail} onChange={(event) => setEditEmail(event.target.value)} /></label>
                    <label className="fr-field"><span className="fr-label">Email confidence</span><select className="fr-select" value={editConfidence} onChange={(event) => setEditConfidence(event.target.value)}>{EMAIL_CONFIDENCE.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                    <label className="fr-field"><span className="fr-label">Public LinkedIn URL (only if sourced)</span><input className="fr-input" type="url" value={editLinkedinUrl} onChange={(event) => setEditLinkedinUrl(event.target.value)} /></label>
                    <label className="fr-field"><span className="fr-label">Email source URL</span><input className="fr-input" type="url" value={editEmailSourceUrl} onChange={(event) => setEditEmailSourceUrl(event.target.value)} /></label>
                    <label className="fr-field" style={{ gridColumn: "1 / -1" }}><span className="fr-label">Founder Source URL</span><input className="fr-input" type="url" value={editSource} onChange={(event) => setEditSource(event.target.value)} /></label>
                  </div>
                  <label className="fr-field"><span className="fr-label">Background summary</span><textarea className="fr-textarea" value={editBackground} onChange={(event) => setEditBackground(event.target.value)} /></label>
                  <label className="fr-field"><span className="fr-label">Experience highlights (one per line)</span><textarea className="fr-textarea" value={editExperienceText} onChange={(event) => setEditExperienceText(event.target.value)} /></label>
                  <div className="fr-row">
                    <button type="button" className="fr-btn fr-btn-primary" onClick={save} disabled={busy}>{busy ? "Saving…" : "Save Changes"}</button>
                    <button type="button" className="fr-btn" onClick={() => setEditing(false)}>Cancel</button>
                  </div>
                </div>
              ) : (
                <>
                  {selectedStartup && (
                    <div style={{ padding: "10px 12px", borderRadius: 8, background: "var(--fr-canvas)", border: "1px solid var(--fr-border)" }}>
                      <div className="fr-between">
                        <strong style={{ fontSize: 13 }}>{selectedStartup.name}</strong>
                        <div className="fr-row" style={{ gap: 6 }}>
                          <span className="fr-pill fr-pill-violet">{selectedStartup.sector}</span>
                          <span className="fr-pill">{selectedStartup.stage}</span>
                          <span className="fr-pill">{selectedStartup.city}</span>
                        </div>
                      </div>
                      {selectedStartup.summary && (
                        <p className="fr-card-sub" style={{ marginTop: 6 }}>{selectedStartup.summary}</p>
                      )}
                      {selectedStartup.website_url && (
                        <a href={selectedStartup.website_url} target="_blank" rel="noreferrer" style={{ fontSize: 12.5 }}>
                          {selectedStartup.website_url}
                        </a>
                      )}
                    </div>
                  )}

                  <div>
                    <strong style={{ fontSize: 13 }}>Background &amp; Experience</strong>
                    <p className="fr-card-sub" style={{ marginTop: 4 }}>
                      {selected.background || "No verified bio/background recorded yet."}
                    </p>
                    {selected.experience?.length > 0 && (
                      <ul style={{ margin: "6px 0 0 18px", padding: 0, fontSize: 12.5, color: "var(--fr-text-secondary)" }}>
                        {selected.experience.map((item, idx) => <li key={idx}>{item}</li>)}
                      </ul>
                    )}
                  </div>

                  <div style={{ padding: "10px 12px", borderRadius: 8, border: "1px solid var(--fr-border)" }}>
                    <strong style={{ fontSize: 13 }}>Contact Info &amp; Provenance</strong>
                    <div className="fr-stack" style={{ gap: 6, marginTop: 6, fontSize: 12.5 }}>
                      <div>
                        Email: <strong>{selected.email || "Unknown — not published"}</strong>{" "}
                        <span className={`fr-pill ${confidenceBadgeClass(selected.email_confidence)}`}>
                          {selected.email_confidence.replace(/_/g, " ")}
                        </span>
                      </div>
                      <div>
                        Public LinkedIn:{" "}
                        {selected.linkedin_url ? (
                          <a href={selected.linkedin_url} target="_blank" rel="noreferrer">{selected.linkedin_url}</a>
                        ) : (
                          <span className="fr-card-sub">Not sourced</span>
                        )}
                      </div>
                      <div>
                        Source URL:{" "}
                        {selected.source_url ? (
                          <a href={selected.source_url} target="_blank" rel="noreferrer">{selected.source_url}</a>
                        ) : (
                          <span className="fr-card-sub">Missing source</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {selected.match ? (
                    <div style={{ padding: "10px 12px", borderRadius: 8, background: "var(--fr-canvas)", border: "1px solid var(--fr-border)" }}>
                      <div className="fr-between">
                        <strong style={{ fontSize: 13 }}>Relevant Career Connection &amp; Match Score</strong>
                        <span className="fr-pill fr-pill-violet">
                          {selected.match.score}/100 · {selected.match.tier}
                        </span>
                      </div>
                      {selected.match.reasons?.length > 0 && (
                        <div className="fr-row" style={{ gap: 6, marginTop: 8, flexWrap: "wrap" }}>
                          {selected.match.reasons.map((r) => <span key={r} className="fr-pill fr-pill-green">{r}</span>)}
                        </div>
                      )}
                      {selected.match.recommended_angle && (
                        <p className="fr-card-sub" style={{ marginTop: 8 }}>
                          <strong>Recommended angle:</strong> {selected.match.recommended_angle}
                        </p>
                      )}
                      {selected.match.missing_information?.length > 0 && (
                        <p className="fr-card-sub" style={{ marginTop: 6, color: "#9a3412" }}>
                          <strong>Missing:</strong> {selected.match.missing_information.join(" · ")}
                        </p>
                      )}
                      {onOpenDraftInStudio && (
                        <div style={{ marginTop: 10 }}>
                          <button type="button" className="fr-btn fr-btn-primary fr-btn-sm" onClick={() => void draftFromProfile()} disabled={busy}>
                            Draft Personalized Email
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="fr-card-sub">Run Recompute Matches in Founder Matches to view personalized fit scoring for this founder.</p>
                  )}
                </>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
