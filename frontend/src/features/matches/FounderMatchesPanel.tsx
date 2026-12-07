import { useState } from "react";
import { createDraftFromMatch, patchMatch, recomputeMatches, seedStartups } from "../../api/client";
import type { FounderMatchItem, NavTabId, StartupItem, StudentProfile } from "../../api/types";

interface FounderMatchesPanelProps {
  profile: StudentProfile | null;
  startups: StartupItem[];
  matches: FounderMatchItem[];
  onRefresh: () => Promise<void>;
  onOpenDraftInStudio: (draftId: string) => void;
  onNavigate: (tab: NavTabId) => void;
  onNotify: (message: string, isError?: boolean) => void;
}

export function FounderMatchesPanel({
  profile,
  startups,
  matches,
  onRefresh,
  onOpenDraftInStudio,
  onNavigate,
  onNotify,
}: FounderMatchesPanelProps) {
  const [tierFilter, setTierFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [industryFilter, setIndustryFilter] = useState("");
  const [locationFilter, setLocationFilter] = useState("");
  const [stageFilter, setStageFilter] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const industryOptions = Array.from(new Set(matches.map((m) => m.startup?.sector || "").filter(Boolean))).sort();
  const locationOptions = Array.from(new Set(matches.map((m) => m.startup?.city || "").filter(Boolean))).sort();
  const stageOptions = Array.from(new Set(matches.map((m) => m.startup?.stage || "").filter(Boolean))).sort();

  const filtered = matches.filter((m) => {
    if (tierFilter && m.tier !== tierFilter) return false;
    if (statusFilter && m.status !== statusFilter) return false;
    if (industryFilter && !`${m.startup?.sector || ""} ${(m.startup?.industry_tags || []).join(" ")}`.toLowerCase().includes(industryFilter.toLowerCase())) return false;
    if (locationFilter && m.startup?.city !== locationFilter) return false;
    if (stageFilter && m.startup?.stage !== stageFilter) return false;
    if (!statusFilter && ["closed", "dismissed"].includes(m.status)) return false;
    return true;
  });

  const handleRecompute = async () => {
    setBusyId("recompute");
    try {
      if (startups.length === 0) {
        await seedStartups();
      }
      const res = await recomputeMatches();
      await onRefresh();
      onNotify(`Computed deterministic fit scores for ${res.total} founders.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to compute matches", true);
    } finally {
      setBusyId(null);
    }
  };

  const handleStatus = async (matchId: string, nextStatus: string) => {
    setBusyId(matchId);
    try {
      await patchMatch(matchId, nextStatus);
      await onRefresh();
      onNotify(`Updated founder match to "${nextStatus}".`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to update match", true);
    } finally {
      setBusyId(null);
    }
  };

  const handleDraftColdEmail = async (match: FounderMatchItem) => {
    setBusyId(match.id);
    try {
      const res = await createDraftFromMatch(match.id);
      await onRefresh();
      onNotify(res.draft.needs_manual_personalization
        ? "Saved a draft. It needs manual personalization because sourced facts are incomplete."
        : "Saved a fact-grounded draft. It contains no founder recipient address.");
      onOpenDraftInStudio(res.draft.id);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to draft email", true);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="fr-stack">
      <section className="fr-card">
        <div className="fr-card-header">
          <div>
            <h3 className="fr-card-title">Transparent Founder Match Engine</h3>
            <p className="fr-card-sub">
              Reproducible 100-point score: skills 30, project relevance 25, industry 20, career goals 15, education and experience 10.
            </p>
          </div>
          <div className="fr-row">
            {!profile?.is_complete && (
              <button type="button" className="fr-btn fr-btn-sm" onClick={() => onNavigate("profile")}>
                Complete Profile ({profile?.completeness_score ?? 0}%)
              </button>
            )}
            <button
              type="button"
              className="fr-btn fr-btn-primary fr-btn-sm"
              onClick={handleRecompute}
              disabled={busyId === "recompute"}
            >
              {busyId === "recompute" ? "Scoring..." : "Recompute Matches"}
            </button>
          </div>
        </div>

        <div className="fr-row">
          <select
            className="fr-select"
            style={{ maxWidth: 200 }}
            value={tierFilter}
            onChange={(e) => setTierFilter(e.target.value)}
          >
            <option value="">All Fit Tiers</option>
            <option value="high">High Fit (&ge;72)</option>
            <option value="good">Good Fit (48–71)</option>
            <option value="explore">Explore (&lt;48)</option>
          </select>
          <select
            className="fr-select"
            style={{ maxWidth: 220 }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">Active (Hide Closed)</option>
            <option value="discovered">Discovered</option>
            <option value="matched">Matched</option>
            <option value="drafted">Drafted</option>
            <option value="reviewed">Reviewed</option>
            <option value="test_sent">Test sent</option>
            <option value="contacted">Contacted (manual)</option>
            <option value="replied">Replied (manual)</option>
            <option value="follow_up_required">Follow-up required</option>
            <option value="closed">Closed</option>
          </select>
          <select className="fr-select" style={{ maxWidth: 190 }} value={industryFilter} onChange={(event) => setIndustryFilter(event.target.value)}>
            <option value="">All Industries</option>
            {industryOptions.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
          <select className="fr-select" style={{ maxWidth: 170 }} value={locationFilter} onChange={(event) => setLocationFilter(event.target.value)}>
            <option value="">All Locations</option>
            {locationOptions.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
          <select className="fr-select" style={{ maxWidth: 150 }} value={stageFilter} onChange={(event) => setStageFilter(event.target.value)}>
            <option value="">All Stages</option>
            {stageOptions.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
          <span className="fr-pill">{filtered.length} shown</span>
        </div>
      </section>

      {filtered.length === 0 ? (
        <div className="fr-empty">
          <h4>No founder matches computed yet</h4>
          <p>
            Save your skills &amp; target internship roles in My Profile, then click Recompute Matches to rank the startup
            founders best aligned with your work.
          </p>
          <button type="button" className="fr-btn fr-btn-primary" onClick={handleRecompute}>
            {startups.length === 0 ? "Load Startups & Compute Matches" : "Compute Founder Matches"}
          </button>
        </div>
      ) : (
        <div className="fr-stack">
          {filtered.map((match) => {
            const s = match.startup;
            if (!s) return null;
            return (
              <article key={match.id} className="fr-card" style={{ marginTop: 0 }}>
                <div className="fr-between" style={{ alignItems: "flex-start" }}>
                  <div className="fr-row" style={{ alignItems: "flex-start", gap: 14, flex: 1 }}>
                    <div className="fr-score-ring">
                      {match.score}
                      <span>{match.tier}</span>
                    </div>
                    <div style={{ flex: 1 }}>
                      <div className="fr-row" style={{ gap: 8 }}>
                        <h4 style={{ margin: 0, fontSize: 15.5 }}>{s.name}</h4>
                        <span className="fr-pill fr-pill-violet">{s.sector}</span>
                        <span className="fr-pill">{s.stage}</span>
                        <span className="fr-pill">{s.city}</span>
                        <span
                          className={`fr-pill ${
                            match.status === "matched"
                              ? "fr-pill-green"
                              : match.status === "drafted"
                                ? "fr-pill-blue"
                                : ""
                          }`}
                        >
                          {match.status}
                        </span>
                      </div>
                      <div style={{ fontSize: 13, color: "var(--fr-text-secondary)", marginTop: 4 }}>
                        Founder: <strong>{match.founder?.full_name || "Not sourced"}</strong>{match.founder ? ` (${match.founder.role})` : ""} · Email {match.founder?.email ? `${match.founder.email} (${match.founder.email_confidence.replace(/_/g, " ")})` : "unknown"}
                      </div>
                      <div style={{ fontSize: 11.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em", color: "var(--fr-violet, #6d28d9)", marginTop: 8 }}>
                        What you have in common
                      </div>
                      <div className="fr-row" style={{ gap: 6, marginTop: 4 }}>
                        {match.reasons.map((reason) => (
                          <span key={reason} className="fr-pill fr-pill-green">{reason}</span>
                        ))}
                      </div>
                      {match.recommended_angle && (
                        <div
                          style={{
                            marginTop: 10,
                            padding: "8px 10px",
                            borderRadius: 8,
                            background: "var(--fr-canvas)",
                            border: "1px solid var(--fr-border)",
                            fontSize: 12.5,
                          }}
                        >
                          <strong>Recommended Angle:</strong> {match.recommended_angle}
                        </div>
                      )}
                      <div style={{ marginTop: 12, padding: "10px 12px", borderRadius: 8, background: "var(--fr-canvas)", border: "1px solid var(--fr-border)" }}>
                        <div className="fr-between" style={{ marginBottom: 8 }}>
                          <strong style={{ fontSize: 12.5 }}>Transparent Score Breakdown (100 pts)</strong>
                          <span className="fr-card-sub">Reproducible rubric</span>
                        </div>
                        <div className="fr-grid-3" style={{ gap: 8 }}>
                          {Object.entries(match.match_breakdown || {}).map(([key, value]) => (
                            <div key={key} style={{ fontSize: 12 }}>
                              <div className="fr-between">
                                <span style={{ textTransform: "capitalize" }}>{key.replace(/_/g, " ")}</span>
                                <strong>{value.score}/{value.max}</strong>
                              </div>
                              <div style={{ height: 5, borderRadius: 99, background: "#e2e8f0", marginTop: 4, overflow: "hidden" }}>
                                <div
                                  style={{
                                    width: `${value.max ? Math.min(100, Math.round((value.score / value.max) * 100)) : 0}%`,
                                    height: "100%",
                                    background: "var(--fr-violet, #6d28d9)",
                                  }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                        <div className="fr-stack" style={{ gap: 4, marginTop: 10 }}>
                          {match.matching_skills.length > 0 && (
                            <div style={{ fontSize: 12.5 }}>
                              <strong>Matching skills:</strong> {match.matching_skills.join(", ")}
                            </div>
                          )}
                          {match.matching_projects.length > 0 && (
                            <div style={{ fontSize: 12.5 }}>
                              <strong>Relevant projects:</strong> {match.matching_projects.join(", ")}
                            </div>
                          )}
                          {match.missing_information.length > 0 && (
                            <div style={{ fontSize: 12.5, color: "#9a3412" }}>
                              <strong>Missing information:</strong> {match.missing_information.join(" · ")}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="fr-row" style={{ gap: 8 }}>
                    {match.status !== "matched" && (
                      <button
                        type="button"
                        className="fr-btn fr-btn-sm"
                        onClick={() => handleStatus(match.id, "matched")}
                        disabled={busyId === match.id}
                      >
                        Mark Matched
                      </button>
                    )}
                    {match.status !== "closed" && (
                      <button
                        type="button"
                        className="fr-btn fr-btn-sm"
                        onClick={() => handleStatus(match.id, "closed")}
                        disabled={busyId === match.id}
                      >
                        Close
                      </button>
                    )}
                    <button
                      type="button"
                      className="fr-btn fr-btn-primary fr-btn-sm"
                      onClick={() => handleDraftColdEmail(match)}
                      disabled={busyId === match.id}
                    >
                      {busyId === match.id ? "Drafting..." : "Draft Email"}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
