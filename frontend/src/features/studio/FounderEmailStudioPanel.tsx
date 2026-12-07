import { useEffect, useState } from "react";
import type { FounderDraftItem, StartupItem, StudentProfile } from "../../api/types";
import { regenerateFounderDraft, testSendFounderDraft, updateFounderDraft } from "../../api/client";

interface Props {
  drafts: FounderDraftItem[];
  startups: StartupItem[];
  profile: StudentProfile | null;
  focusedDraftId: string;
  onRefresh: () => Promise<void>;
  onNotify: (message: string, isError?: boolean) => void;
  onNavigateMatches: () => void;
}

export function FounderEmailStudioPanel({ drafts, startups, profile, focusedDraftId, onRefresh, onNotify, onNavigateMatches }: Props) {
  const [draftId, setDraftId] = useState(focusedDraftId);
  const selected = drafts.find((draft) => draft.id === draftId) || drafts[0] || null;
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [testRecipient, setTestRecipient] = useState(profile?.email || "");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (focusedDraftId) setDraftId(focusedDraftId);
  }, [focusedDraftId]);

  useEffect(() => {
    if (profile?.email && !testRecipient) setTestRecipient(profile.email);
  }, [profile?.email]);

  useEffect(() => {
    setSubject(selected?.subject || "");
    setBody(selected?.body || "");
  }, [selected?.id, selected?.subject, selected?.body]);

  const startupName = (draft: FounderDraftItem | null) =>
    draft?.startup_name || startups.find((startup) => startup.id === draft?.startup_id)?.name || "Unknown startup";

  const save = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const updated = await updateFounderDraft(selected.id, { subject, body, reviewed: true });
      setDraftId(updated.id);
      await onRefresh();
      onNotify("Draft saved as reviewed. Test delivery remains fake and goes only to your own address.");
    } catch (error) {
      onNotify(error instanceof Error ? error.message : "Could not save draft", true);
    } finally {
      setBusy(false);
    }
  };

  const regenerate = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const updated = await regenerateFounderDraft(selected.id);
      setSubject(updated.subject);
      setBody(updated.body);
      await onRefresh();
      onNotify("Regenerated a deterministic draft from saved profile and sourced company facts.");
    } catch (error) {
      onNotify(error instanceof Error ? error.message : "Could not regenerate draft", true);
    } finally {
      setBusy(false);
    }
  };

  const testSend = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const result = await testSendFounderDraft(selected.id, testRecipient || profile?.email || undefined);
      await onRefresh();
      onNotify(`Fake test delivery recorded (${result.recipient}) in local outbox.`);
    } catch (error) {
      onNotify(error instanceof Error ? error.message : "Test delivery failed", true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fr-stack">
      <section className="fr-card">
        <div className="fr-card-header">
          <div>
            <h3 className="fr-card-title">Founder Email Studio</h3>
            <p className="fr-card-sub">Drafts use saved candidate facts and source-linked company facts. No founder recipient is stored or sent.</p>
          </div>
          <button type="button" className="fr-btn fr-btn-primary fr-btn-sm" onClick={onNavigateMatches}>Create from a match</button>
        </div>
        {drafts.length > 0 && (
          <label className="fr-field" style={{ maxWidth: 520 }}>
            <span className="fr-label">Saved drafts</span>
            <select className="fr-select" value={selected?.id || ""} onChange={(event) => setDraftId(event.target.value)}>
              {drafts.map((draft) => (
                <option key={draft.id} value={draft.id}>
                  {startupName(draft)} {draft.founder_name ? `(${draft.founder_name})` : ""} · {draft.status} · {draft.updated_at ? new Date(draft.updated_at).toLocaleDateString() : ""}
                </option>
              ))}
            </select>
          </label>
        )}
      </section>

      {!selected ? (
        <div className="fr-empty">
          <h4>No founder drafts yet</h4>
          <p>Open Founder Matches and select “Draft Email” to create a saved, fact-grounded draft.</p>
          <button type="button" className="fr-btn fr-btn-primary" onClick={onNavigateMatches}>Open Founder Matches</button>
        </div>
      ) : (
        <section className="fr-card">
          <div className="fr-between" style={{ alignItems: "flex-start" }}>
            <div>
              <h4 style={{ margin: 0 }}>
                {startupName(selected)}
                {selected.founder_name ? ` · ${selected.founder_name}` : ""}
              </h4>
              <p className="fr-card-sub">
                {selected.founder_role ? `${selected.founder_role} · ` : ""}
                Founder email confidence: {(selected.founder_email_confidence || "unknown").replace(/_/g, " ")} · Status: {selected.status}
              </p>
            </div>
            <div className="fr-row" style={{ gap: 6 }}>
              <span className={`fr-pill ${selected.reviewed ? "fr-pill-green" : "fr-pill-blue"}`}>
                {selected.reviewed ? "Reviewed" : "Pending review"}
              </span>
              {selected.needs_manual_personalization && <span className="fr-pill fr-pill-amber">Needs manual personalization</span>}
            </div>
          </div>

          <label className="fr-field" style={{ marginTop: 18 }}>
            <span className="fr-label">Subject</span>
            <input className="fr-input" value={subject} onChange={(event) => setSubject(event.target.value)} maxLength={120} />
          </label>
          <label className="fr-field" style={{ marginTop: 12 }}>
            <span className="fr-label">Email body</span>
            <textarea className="fr-textarea" value={body} onChange={(event) => setBody(event.target.value)} style={{ minHeight: 240 }} />
          </label>

          <div className="fr-card" style={{ background: "var(--fr-canvas)", marginTop: 12 }}>
            <h4 style={{ marginTop: 0 }}>Facts used &amp; Missing information</h4>
            {selected.facts_used.length === 0 ? <p className="fr-card-sub">No sourced facts were available. Add company sources and profile details.</p> : (
              <div className="fr-stack">
                {selected.facts_used.map((fact, index) => (
                  <div key={`${fact.label}-${index}`} className="fr-between" style={{ gap: 10, alignItems: "flex-start" }}>
                    <div><strong>{fact.label}</strong><div className="fr-card-sub">{fact.value}</div></div>
                    {fact.source_url.startsWith("http") ? <a href={fact.source_url} target="_blank" rel="noreferrer">Source</a> : <span className="fr-pill">{fact.source_url}</span>}
                  </div>
                ))}
              </div>
            )}
            {selected.missing_facts && selected.missing_facts.length > 0 && (
              <div style={{ marginTop: 10, paddingTop: 10, borderTop: "1px solid var(--fr-border)" }}>
                <strong style={{ fontSize: 12.5, color: "#9a3412" }}>Missing facts (flag for manual review):</strong>
                <div className="fr-row" style={{ gap: 6, marginTop: 6, flexWrap: "wrap" }}>
                  {selected.missing_facts.map((item) => (
                    <span key={item} className="fr-pill fr-pill-amber">{item}</span>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="fr-grid-2" style={{ marginTop: 14, alignItems: "end" }}>
            <label className="fr-field">
              <span className="fr-label">Test-only recipient (your saved email or .test address only)</span>
              <input
                className="fr-input"
                value={testRecipient}
                onChange={(event) => setTestRecipient(event.target.value)}
                placeholder={profile?.email || "student@example.test"}
              />
            </label>
            <div className="fr-row" style={{ gap: 8 }}>
              <button type="button" className="fr-btn fr-btn-primary" onClick={save} disabled={busy}>{busy ? "Saving…" : "Save as Reviewed"}</button>
              <button type="button" className="fr-btn" onClick={regenerate} disabled={busy}>Regenerate</button>
              <button
                type="button"
                className="fr-btn fr-btn-soft"
                onClick={testSend}
                disabled={busy || !selected.reviewed || !(testRecipient.trim() || profile?.email)}
              >
                Test Send Only
              </button>
            </div>
          </div>
          <p className="fr-card-sub" style={{ marginTop: 8 }}>
            No bulk sending or automatic external outreach exists. Fake test delivery only goes to your own address or a local <code>.test</code> sandbox address.
          </p>
        </section>
      )}
    </div>
  );
}
