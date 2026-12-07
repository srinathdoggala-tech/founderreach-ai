import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import {
  activateCampaign,
  approveBulkDrafts,
  approveDraft,
  createCampaign,
  createDraft,
  createTemplate,
  generateDraft,
  generateSubjectVariants,
  patchCampaign,
  patchDraft,
  seedTemplates,
  updateSettings,
} from "../../api/client";
import type { CampaignItem, ContactItem, DraftItem, SettingsData, TemplateItem } from "../../api/types";

interface EmailStudioPanelProps {
  contacts: ContactItem[];
  drafts: DraftItem[];
  templates: TemplateItem[];
  campaigns: CampaignItem[];
  settings: SettingsData | null;
  focusedContactId: string;
  focusedDraftId: string;
  onRefresh: () => Promise<void>;
  onOpenOutbox: () => void;
  onNotify: (message: string, isError?: boolean) => void;
}

const TOKEN_HINTS = [
  "{{first_name}}",
  "{{business_name}}",
  "{{niche}}",
  "{{personalization}}",
  "{{stage}}",
  "{{city}}",
];

function resolveTokensPreview(text: string, contact: ContactItem | undefined): string {
  if (!contact) return text;
  const displayName = contact.creator_name || contact.business_name || contact.email.split("@")[0] || "there";
  const firstName = displayName.split(" ")[0] || "there";
  const custom = contact.custom_fields || {};
  const map: Record<string, string> = {
    email: contact.email,
    first_name: firstName,
    full_name: displayName,
    name: displayName,
    creator_name: contact.creator_name || displayName,
    business_name: contact.business_name || "your startup",
    company: contact.business_name || "your startup",
    website: contact.website_url || "your product",
    website_url: contact.website_url || "your product",
    niche: contact.lead_category || "your sector",
    lead_category: contact.lead_category || "your sector",
    personalization: contact.personalization || contact.notes || "",
    notes: contact.notes || "",
    stage: String(custom.stage || "early-stage"),
    city: String(custom.city || "India"),
  };
  return (text || "").replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (orig, key) => {
    const k = String(key).toLowerCase();
    return k in map ? map[k] : orig;
  });
}

export function EmailStudioPanel({
  contacts,
  drafts,
  templates,
  campaigns,
  settings,
  focusedContactId,
  focusedDraftId,
  onRefresh,
  onOpenOutbox,
  onNotify,
}: EmailStudioPanelProps) {
  const [subTab, setSubTab] = useState<"composer" | "templates" | "sequences">("composer");
  const [contactId, setContactId] = useState(focusedContactId || contacts[0]?.id || "");
  const [editingDraftId, setEditingDraftId] = useState<string>(focusedDraftId || "");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [provider, setProvider] = useState<"auto" | "local" | "groq" | "gemini">("auto");
  const [tone, setTone] = useState("Concise & Technical");
  const [length, setLength] = useState("medium");
  const [instruction, setInstruction] = useState("");
  const [subjectVariants, setSubjectVariants] = useState<string[]>([]);
  const [selectedDraftIds, setSelectedDraftIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  // Templates state
  const [tplName, setTplName] = useState("");
  const [tplSubject, setTplSubject] = useState("");
  const [tplBody, setTplBody] = useState("");

  // Sequences state
  const [campName, setCampName] = useState("");
  const [campGoal, setCampGoal] = useState("Land a 6-month engineering internship with proof-of-work projects");
  const [campTags, setCampTags] = useState("");

  useEffect(() => {
    if (focusedContactId) {
      setContactId(focusedContactId);
    } else if (!contactId && contacts[0]?.id) {
      setContactId(contacts[0].id);
    }
  }, [focusedContactId, contacts, contactId]);

  // Only populate editor when user switches focused/selected draft — never wipe active typing on refresh!
  useEffect(() => {
    if (!focusedDraftId) return;
    const match = drafts.find((d) => d.id === focusedDraftId);
    if (match) {
      setEditingDraftId(match.id);
      setContactId(match.contact_id);
      setSubject(match.subject);
      setBody(match.body);
      setSubTab("composer");
    }
  }, [focusedDraftId]); // intentional single trigger per focused selection

  const activeContact = contacts.find((c) => c.id === contactId);
  const contactMap = new Map(contacts.map((c) => [c.id, c]));

  const selectDraftForEdit = (draft: DraftItem) => {
    setEditingDraftId(draft.id);
    setContactId(draft.contact_id);
    setSubject(draft.subject);
    setBody(draft.body);
    setSubjectVariants([]);
  };

  const handleGenerate = async () => {
    if (!contactId) {
      onNotify("Select a founder contact first.", true);
      return;
    }
    setBusy(true);
    try {
      const created = await generateDraft({
        contact_id: contactId,
        provider,
        tone,
        length,
        instruction: instruction.trim() || undefined,
      });
      await onRefresh();
      if (created.id) {
        setEditingDraftId(created.id);
        setSubject(created.subject);
        setBody(created.body);
        setSubjectVariants([]);
        onNotify(`Generated draft (${created.ai_provider || provider}).`);
      } else {
        onNotify(`Draft generation failed: ${created.error_code || "unknown"}`, true);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Draft generation failed", true);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveManual = async () => {
    if (!contactId) {
      onNotify("Select a founder contact first.", true);
      return;
    }
    setBusy(true);
    try {
      const saved = editingDraftId
        ? await patchDraft(editingDraftId, { subject, body })
        : await createDraft({ contact_id: contactId, subject, body });
      setEditingDraftId(saved.id);
      await onRefresh();
      onNotify("Draft saved cleanly.");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to save draft", true);
    } finally {
      setBusy(false);
    }
  };

  const handleVariants = async () => {
    if (!editingDraftId) {
      onNotify("Generate or select a saved draft first to brainstorm subject lines.", true);
      return;
    }
    setBusy(true);
    try {
      const res = await generateSubjectVariants(editingDraftId);
      setSubjectVariants(res.variants || []);
      onNotify("Generated 3 alternative subject lines.");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Subject variants failed", true);
    } finally {
      setBusy(false);
    }
  };

  const handleApproveAndTestSend = async (draftIdToSend: string) => {
    setBusy(true);
    try {
      const res = await approveDraft(draftIdToSend);
      await onRefresh();
      const status = String(res.delivery_status || "queued");
      if (status === "sent") {
        onNotify("Approved and simulated test delivery! View it in Outreach Tracker -> Test Outbox.");
      } else {
        onNotify(`Draft approved (${status}). Check Send Queue / Settings caps.`);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Approval failed", true);
    } finally {
      setBusy(false);
    }
  };

  const handleEnableTestSendMode = async () => {
    try {
      await updateSettings({
        dry_run: false,
        canary_verified: true,
        send_window_start: "00:00",
        send_window_end: "23:59",
        send_delay_s: 0,
      });
      await onRefresh();
      onNotify("Switched from Dry-Run to Test-Send Ready (Fake Transport Only).");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Could not enable test mode", true);
    }
  };

  const handleApplyTemplateToComposer = (tpl: TemplateItem) => {
    setEditingDraftId("");
    setSubject(resolveTokensPreview(tpl.subject_template, activeContact));
    setBody(resolveTokensPreview(tpl.body_template, activeContact));
    setSubTab("composer");
    onNotify(`Applied template "${tpl.name}" to Composer.`);
  };

  const handleCreateTemplate = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await createTemplate({
        name: tplName,
        subject_template: tplSubject,
        body_template: tplBody,
      });
      setTplName("");
      setTplSubject("");
      setTplBody("");
      await onRefresh();
      onNotify("Template saved.");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to save template", true);
    }
  };

  const handleSeedTemplates = async () => {
    try {
      const res = await seedTemplates();
      await onRefresh();
      onNotify(`Loaded ${res.added} starter student-to-founder templates (${res.total} total).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to seed templates", true);
    }
  };

  const handleCreateCampaign = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await createCampaign({ name: campName, goal: campGoal, target_tags: campTags, provider: "auto" });
      setCampName("");
      setCampTags("");
      await onRefresh();
      onNotify("Generated 3-step sequence plan (zero API key baseline supported).");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to create sequence", true);
    }
  };

  const handleActivateCampaign = async (camp: CampaignItem) => {
    try {
      const res = await activateCampaign(camp.id);
      await onRefresh();
      setSubTab("composer");
      onNotify(`Activated "${camp.name}": created ${res.drafts_created} Step-1 drafts for review.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Activation failed", true);
    }
  };

  return (
    <div className="fr-stack">
      <div className="fr-subtabs">
        <button
          type="button"
          className={`fr-subtab ${subTab === "composer" ? "active" : ""}`}
          onClick={() => setSubTab("composer")}
        >
          Composer &amp; Draft Queue ({drafts.length})
        </button>
        <button
          type="button"
          className={`fr-subtab ${subTab === "templates" ? "active" : ""}`}
          onClick={() => setSubTab("templates")}
        >
          Templates ({templates.length})
        </button>
        <button
          type="button"
          className={`fr-subtab ${subTab === "sequences" ? "active" : ""}`}
          onClick={() => setSubTab("sequences")}
        >
          3-Step Sequences ({campaigns.length})
        </button>
      </div>

      {settings?.dry_run && (
        <div className="fr-banner fr-banner-amber">
          <div>
            <strong>Dry-Run is active:</strong> You can generate and save drafts freely, while Approve &amp; Test-Send stays locked
            until you enable <strong>Test-Send Ready</strong> (still uses Fake Outbox — never sends real emails).
          </div>
          <button type="button" className="fr-btn fr-btn-primary fr-btn-sm" onClick={handleEnableTestSendMode}>
            Enable Test-Send Ready
          </button>
        </div>
      )}

      {subTab === "composer" && (
        <div className="fr-grid-2" style={{ gridTemplateColumns: "1.15fr 1fr", alignItems: "start" }}>
          <section className="fr-card" style={{ marginTop: 0 }}>
            <div className="fr-card-header">
              <div>
                <h3 className="fr-card-title">Personalized Cold Email Composer</h3>
                <p className="fr-card-sub">
                  Uses deterministic local templates by default, or optional Groq/Gemini keys if configured in Settings.
                </p>
              </div>
              {editingDraftId && (
                <button
                  type="button"
                  className="fr-btn fr-btn-sm"
                  onClick={() => {
                    setEditingDraftId("");
                    setSubject("");
                    setBody("");
                    setSubjectVariants([]);
                  }}
                >
                  New Blank Draft
                </button>
              )}
            </div>

            <div className="fr-stack">
              <div className="fr-grid-2">
                <label className="fr-field">
                  <span className="fr-label">Target Founder</span>
                  <select className="fr-select" value={contactId} onChange={(e) => setContactId(e.target.value)}>
                    <option value="">Select founder contact...</option>
                    {contacts.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.creator_name || c.email} ({c.business_name || "No startup"})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="fr-field">
                  <span className="fr-label">Generator Engine</span>
                  <select
                    className="fr-select"
                    value={provider}
                    onChange={(e) => setProvider(e.target.value as "auto" | "local" | "groq" | "gemini")}
                  >
                    <option value="auto">Auto (Local Zero-Key / Optional AI)</option>
                    <option value="local">Local Deterministic Engine (Zero Key)</option>
                    <option value="groq">Groq LLM (Optional Key)</option>
                    <option value="gemini">Gemini LLM (Optional Key)</option>
                  </select>
                </label>
              </div>

              <div className="fr-grid-2">
                <label className="fr-field">
                  <span className="fr-label">Tone</span>
                  <select className="fr-select" value={tone} onChange={(e) => setTone(e.target.value)}>
                    {["Concise & Technical", "Professional", "Friendly", "Direct"].map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </label>
                <label className="fr-field">
                  <span className="fr-label">Length</span>
                  <select className="fr-select" value={length} onChange={(e) => setLength(e.target.value)}>
                    <option value="short">Short (~75 words)</option>
                    <option value="medium">Medium (~120 words)</option>
                    <option value="long">Detailed (~180 words)</option>
                  </select>
                </label>
              </div>

              <label className="fr-field">
                <span className="fr-label">Optional Angle / Instruction</span>
                <input
                  className="fr-input"
                  value={instruction}
                  onChange={(e) => setInstruction(e.target.value)}
                  placeholder="e.g. Mention my FastAPI webhook microservice and ask for a 10-min chat"
                />
              </label>

              <div className="fr-row">
                <button type="button" className="fr-btn fr-btn-soft" onClick={handleGenerate} disabled={busy || !contactId}>
                  {busy ? "Working..." : "Generate Personalized Draft"}
                </button>
                <button type="button" className="fr-btn" onClick={handleVariants} disabled={busy || !editingDraftId}>
                  3 Subject Ideas
                </button>
              </div>

              {subjectVariants.length > 0 && (
                <div className="fr-row" style={{ gap: 6 }}>
                  {subjectVariants.map((variant) => (
                    <button
                      key={variant}
                      type="button"
                      className="fr-btn fr-btn-sm fr-btn-soft"
                      onClick={() => setSubject(variant)}
                    >
                      Use: {variant}
                    </button>
                  ))}
                </div>
              )}

              <label className="fr-field">
                <span className="fr-label">Subject</span>
                <input
                  className="fr-input"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Subject line (<60 chars recommended)"
                />
              </label>

              <label className="fr-field">
                <span className="fr-label">Email Body</span>
                <textarea
                  className="fr-textarea"
                  style={{ minHeight: 200 }}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Write or generate your personalized cold email..."
                />
              </label>

              <div className="fr-between">
                <button type="button" className="fr-btn" onClick={handleSaveManual} disabled={busy || !contactId}>
                  {editingDraftId ? "Update Draft" : "Save Manual Draft"}
                </button>
                <div className="fr-row">
                  <button type="button" className="fr-btn fr-btn-sm" onClick={onOpenOutbox}>
                    Inspect Test Outbox
                  </button>
                  {editingDraftId && (
                    <button
                      type="button"
                      className="fr-btn fr-btn-primary"
                      onClick={() => handleApproveAndTestSend(editingDraftId)}
                      disabled={busy}
                    >
                      Approve &amp; Test-Send
                    </button>
                  )}
                </div>
              </div>
            </div>
          </section>

          <section className="fr-card" style={{ marginTop: 0 }}>
            <div className="fr-card-header">
              <div>
                <h3 className="fr-card-title">Drafts Queue</h3>
                <p className="fr-card-sub">Click a draft to edit or approve for Test Outbox.</p>
              </div>
              {selectedDraftIds.length > 0 && (
                <button
                  type="button"
                  className="fr-btn fr-btn-primary fr-btn-sm"
                  onClick={async () => {
                    try {
                      const res = await approveBulkDrafts(selectedDraftIds);
                      setSelectedDraftIds([]);
                      await onRefresh();
                      onNotify(`Bulk approved ${res.approved} drafts (${res.queued} queued).`);
                    } catch (err) {
                      onNotify(err instanceof Error ? err.message : "Bulk approve failed", true);
                    }
                  }}
                >
                  Approve Selected ({selectedDraftIds.length})
                </button>
              )}
            </div>

            {drafts.length === 0 ? (
              <div className="fr-empty">
                <h4>No drafts yet</h4>
                <p>Select a founder on the left and click Generate Personalized Draft to build your first email.</p>
              </div>
            ) : (
              <div className="fr-stack">
                {drafts.map((d) => {
                  const c = contactMap.get(d.contact_id);
                  return (
                    <div
                      key={d.id}
                      onClick={() => selectDraftForEdit(d)}
                      style={{
                        padding: 12,
                        borderRadius: 8,
                        border: editingDraftId === d.id ? "1px solid var(--fr-violet)" : "1px solid var(--fr-border)",
                        background: editingDraftId === d.id ? "#f5f3ff" : "var(--fr-canvas)",
                        cursor: "pointer",
                      }}
                    >
                      <div className="fr-between">
                        <div className="fr-row" style={{ gap: 8 }}>
                          <input
                            type="checkbox"
                            checked={selectedDraftIds.includes(d.id)}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) =>
                              setSelectedDraftIds((prev) =>
                                e.target.checked ? [...prev, d.id] : prev.filter((id) => id !== d.id),
                              )
                            }
                          />
                          <strong style={{ fontSize: 13.5 }}>{d.subject || "(No subject)"}</strong>
                        </div>
                        <span className={`fr-pill ${d.approved ? "fr-pill-green" : "fr-pill-amber"}`}>
                          {d.approved ? "Approved" : d.ai_provider || "draft"}
                        </span>
                      </div>
                      <div style={{ fontSize: 12, color: "var(--fr-text-muted)", marginTop: 4 }}>
                        To: {c ? `${c.creator_name || c.email} (${c.business_name || ""})` : d.contact_id}
                      </div>
                      {!d.approved && (
                        <div className="fr-row" style={{ marginTop: 8 }} onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            className="fr-btn fr-btn-primary fr-btn-sm"
                            onClick={() => handleApproveAndTestSend(d.id)}
                          >
                            Approve &amp; Test-Send
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {subTab === "templates" && (
        <div className="fr-grid-2">
          <section className="fr-card" style={{ marginTop: 0 }}>
            <div className="fr-card-header">
              <div>
                <h3 className="fr-card-title">Create Reusable Template</h3>
                <p className="fr-card-sub">Insert merge tokens resolved per founder &amp; startup CSV metadata.</p>
              </div>
              <button type="button" className="fr-btn fr-btn-soft fr-btn-sm" onClick={handleSeedTemplates}>
                Load Starter Internship Templates
              </button>
            </div>
            <div className="fr-row" style={{ gap: 6, marginBottom: 12 }}>
              {TOKEN_HINTS.map((tok) => (
                <button
                  key={tok}
                  type="button"
                  className="fr-btn fr-btn-sm"
                  onClick={() => setTplBody((prev) => `${prev}${prev && !prev.endsWith(" ") ? " " : ""}${tok}`)}
                >
                  + {tok}
                </button>
              ))}
            </div>
            <form className="fr-stack" onSubmit={handleCreateTemplate}>
              <input className="fr-input" required placeholder="Template Name" value={tplName} onChange={(e) => setTplName(e.target.value)} />
              <input className="fr-input" required placeholder="Subject Template (e.g. Intern note for {{business_name}})" value={tplSubject} onChange={(e) => setTplSubject(e.target.value)} />
              <textarea className="fr-textarea" required placeholder="Body Template..." value={tplBody} onChange={(e) => setTplBody(e.target.value)} />
              <button type="submit" className="fr-btn fr-btn-primary">Save Template</button>
            </form>
          </section>

          <section className="fr-card" style={{ marginTop: 0 }}>
            <div className="fr-card-header">
              <div>
                <h3 className="fr-card-title">Saved Templates</h3>
                <p className="fr-card-sub">Apply directly in the Composer for the selected founder.</p>
              </div>
            </div>
            {templates.length === 0 ? (
              <div className="fr-empty">
                <h4>No templates saved yet</h4>
                <p>Click "Load Starter Internship Templates" on the left to load ready-to-use student cold outreach templates.</p>
                <button type="button" className="fr-btn fr-btn-primary fr-btn-sm" onClick={handleSeedTemplates}>
                  Load Starter Templates
                </button>
              </div>
            ) : (
              <div className="fr-stack">
                {templates.map((tpl) => (
                  <div key={tpl.id} style={{ padding: 12, borderRadius: 8, border: "1px solid var(--fr-border)", background: "var(--fr-canvas)" }}>
                    <div className="fr-between">
                      <strong>{tpl.name}</strong>
                      <button type="button" className="fr-btn fr-btn-soft fr-btn-sm" onClick={() => handleApplyTemplateToComposer(tpl)}>
                        Use in Composer
                      </button>
                    </div>
                    <div style={{ fontSize: 12.5, fontWeight: 600, marginTop: 6 }}>{tpl.subject_template}</div>
                    <pre className="fr-email-pre" style={{ marginTop: 6 }}>{tpl.body_template}</pre>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {subTab === "sequences" && (
        <div className="fr-stack">
          <section className="fr-card">
            <div className="fr-card-header">
              <div>
                <h3 className="fr-card-title">Build a 3-Step Founder Outreach Sequence</h3>
                <p className="fr-card-sub">Generates Step 1 (intro), Step 2 (trial task offer), and Step 3 (polite breakup) without needing API keys.</p>
              </div>
            </div>
            <form className="fr-grid-3" onSubmit={handleCreateCampaign}>
              <input className="fr-input" required placeholder="Sequence Name (e.g. Bengaluru Fintech Interns)" value={campName} onChange={(e) => setCampName(e.target.value)} />
              <input className="fr-input" required placeholder="Sequence Goal" value={campGoal} onChange={(e) => setCampGoal(e.target.value)} />
              <div className="fr-row">
                <input className="fr-input" style={{ flex: 1 }} placeholder="Filter tags (optional, e.g. fintech,seed)" value={campTags} onChange={(e) => setCampTags(e.target.value)} />
                <button type="submit" className="fr-btn fr-btn-primary">Generate 3-Step Plan</button>
              </div>
            </form>
          </section>

          {campaigns.length === 0 ? (
            <div className="fr-empty">
              <h4>No 3-step sequences created yet</h4>
              <p>Create a structured sequence plan above to generate individualized Step-1 drafts across matching founder segments.</p>
            </div>
          ) : (
            <div className="fr-stack">
              {campaigns.map((camp) => (
                <article key={camp.id} className="fr-card" style={{ marginTop: 0 }}>
                  <div className="fr-between" style={{ marginBottom: 12 }}>
                    <div>
                      <h4 style={{ margin: 0 }}>{camp.name}</h4>
                      <div className="fr-card-sub">
                        Goal: {camp.goal} · Tags: {camp.target_tags || "All founders"} · Founders: {camp.contacts_count} · Sent: {camp.sent_count} · Stopped: {camp.stopped_count}
                      </div>
                    </div>
                    <div className="fr-row">
                      <span className={`fr-pill ${camp.status === "active" ? "fr-pill-green" : "fr-pill-violet"}`}>{camp.status}</span>
                      <button type="button" className="fr-btn fr-btn-primary fr-btn-sm" onClick={() => handleActivateCampaign(camp)}>
                        Activate Step-1 Drafts
                      </button>
                    </div>
                  </div>
                  <div className="fr-grid-3">
                    {(["step_1_draft", "step_2_draft", "step_3_draft"] as const).map((key, idx) => {
                      const step = camp[key];
                      return (
                        <div key={key} style={{ padding: 12, border: "1px solid var(--fr-border)", borderRadius: 8, background: "var(--fr-canvas)" }}>
                          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--fr-violet)" }}>Step {idx + 1}</div>
                          <div style={{ fontSize: 13, fontWeight: 600, marginTop: 4 }}>{step.subject}</div>
                          <pre className="fr-email-pre" style={{ marginTop: 6 }}>{step.body}</pre>
                          <button
                            type="button"
                            className="fr-btn fr-btn-sm"
                            style={{ marginTop: 8 }}
                            onClick={async () => {
                              await patchCampaign(camp.id, { status: "reviewed" });
                              await onRefresh();
                            }}
                          >
                            Mark Reviewed
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
