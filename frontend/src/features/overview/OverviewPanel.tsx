import type {
  FounderDraftItem,
  FounderItem,
  FounderMatchItem,
  NavTabId,
  OverviewMetrics,
  StartupItem,
  StudentProfile,
  TestOutboxEmail,
} from "../../api/types";
import { loadSampleProfile, recomputeMatches, seedStartups } from "../../api/client";

interface OverviewPanelProps {
  profile: StudentProfile | null;
  metrics: OverviewMetrics | null;
  startups: StartupItem[];
  matches: FounderMatchItem[];
  founders: FounderItem[];
  founderDrafts: FounderDraftItem[];
  outbox: TestOutboxEmail[];
  onNavigate: (tab: NavTabId) => void;
  onRefresh: () => Promise<void>;
  onNotify: (message: string, isError?: boolean) => void;
}

const PIPELINE_LABELS: Array<[string, string]> = [
  ["discovered", "Discovered"],
  ["matched", "Matched"],
  ["drafted", "Drafted"],
  ["reviewed", "Reviewed"],
  ["test_sent", "Test sent"],
  ["contacted", "Contacted"],
  ["replied", "Replied"],
  ["follow_up_required", "Follow-up"],
  ["closed", "Closed"],
];

export function OverviewPanel({
  profile,
  metrics,
  startups,
  matches,
  founders,
  founderDrafts,
  outbox,
  onNavigate,
  onRefresh,
  onNotify,
}: OverviewPanelProps) {
  const totalStartups = metrics?.total_startups ?? startups.length;
  const totalFounders = metrics?.total_founders ?? founders.length;
  const profileCompletion = metrics?.profile_completion ?? profile?.completeness_score ?? 0;
  const highMatches = matches.filter((m) => m.tier === "high").length;
  const highFounderMatches = metrics?.high_match_founders ?? matches.filter((match) => Boolean(match.founder_id) && match.tier === "high").length;
  const emailsDrafted = metrics?.emails_drafted ?? founderDrafts.length;
  const emailsReviewed = metrics?.emails_reviewed ?? founderDrafts.filter((draft) => draft.reviewed).length;
  const testSentCount = metrics?.test_sends ?? outbox.filter((item) => item.source === "founderreach_test").length;
  const pipeline = metrics?.outreach_pipeline || {
    discovered: 0,
    matched: 0,
    drafted: 0,
    reviewed: 0,
    test_sent: 0,
    contacted: 0,
    replied: 0,
    follow_up_required: 0,
    closed: 0,
  };

  const handleQuickSetup = async () => {
    try {
      await loadSampleProfile();
      await seedStartups();
      await recomputeMatches();
      await onRefresh();
      onNotify("Loaded sample candidate profile and curated source-linked Indian startups, then computed local match scores. No emails were sent.");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Quick demo setup failed", true);
    }
  };

  const steps = [
    {
      title: "1. Complete My Profile",
      done: Boolean(profile?.is_complete),
      desc: profile?.is_complete
        ? `${profile.full_name} · ${profile.skills.slice(0, 3).join(", ")}`
        : "Add your college, target internship roles, skills, and proof-of-work projects.",
      actionLabel: profile?.is_complete ? "Edit Profile" : "Open My Profile",
      tab: "profile" as NavTabId,
    },
    {
      title: "2. Discover Indian Startups",
      done: startups.length > 0,
      desc:
        startups.length > 0
          ? `${startups.length} startups indexed across Bengaluru, Mumbai, Delhi NCR, Pune, and Hyderabad.`
          : "Load the curated sample Indian startups directory or add custom founders.",
      actionLabel: startups.length > 0 ? "Browse Startups" : "Discover Startups",
      tab: "discover" as NavTabId,
    },
    {
      title: "3. Score Founder Matches",
      done: matches.length > 0,
      desc:
        matches.length > 0
          ? `${highMatches} high-fit records scored using the visible 30/25/20/15/10 components.`
          : "Run deterministic matching against your skills and preferred sectors.",
      actionLabel: "View Founder Matches",
      tab: "matches" as NavTabId,
    },
    {
      title: "4. Draft & Test-Send Safely",
      done: founderDrafts.length > 0,
      desc: "Save a fact-grounded draft. Fake test delivery can only go to your own profile email.",
      actionLabel: "Open Email Studio",
      tab: "studio" as NavTabId,
    },
  ];

  return (
    <div className="fr-stack">
      <div className="fr-banner">
        <div>
          <strong>FounderReach safety:</strong> Founder records are research-only. Drafts never store a founder recipient, and test delivery uses a fake transport to your own profile email.
        </div>
        <button type="button" className="fr-btn fr-btn-primary fr-btn-sm" onClick={handleQuickSetup}>
          1-Click Demo Workspace Setup
        </button>
      </div>

      <section className="fr-stats-grid">
        <div className="fr-stat-card">
          <div className="fr-stat-label">Profile Completion</div>
          <div className="fr-stat-value">{profileCompletion}%</div>
          <div className="fr-stat-hint">{profile?.full_name || "Not completed yet"}</div>
        </div>
        <div className="fr-stat-card">
          <div className="fr-stat-label">Total Startups</div>
          <div className="fr-stat-value">{totalStartups}</div>
          <div className="fr-stat-hint">Stored sourced startup records</div>
        </div>
        <div className="fr-stat-card">
          <div className="fr-stat-label">Total Founders</div>
          <div className="fr-stat-value">{totalFounders}</div>
          <div className="fr-stat-hint">Normalized sourced founder records</div>
        </div>
        <div className="fr-stat-card">
          <div className="fr-stat-label">High-Match Founders</div>
          <div className="fr-stat-value">{highFounderMatches}</div>
          <div className="fr-stat-hint">Scored at 72 or above</div>
        </div>
        <div className="fr-stat-card">
          <div className="fr-stat-label">Emails Drafted</div>
          <div className="fr-stat-value">{emailsDrafted}</div>
          <div className="fr-stat-hint">Grounded local drafts</div>
        </div>
        <div className="fr-stat-card">
          <div className="fr-stat-label">Emails Reviewed</div>
          <div className="fr-stat-value">{emailsReviewed}</div>
          <div className="fr-stat-hint">Verified for factual accuracy</div>
        </div>
        <div className="fr-stat-card">
          <div className="fr-stat-label">Test Sends</div>
          <div className="fr-stat-value">{testSentCount}</div>
          <div className="fr-stat-hint">Recorded in fake transport outbox</div>
        </div>
        <div className="fr-stat-card">
          <div className="fr-stat-label">Contacted / Replied</div>
          <div className="fr-stat-value">{(pipeline.contacted || 0) + (pipeline.replied || 0)}</div>
          <div className="fr-stat-hint">Manual outreach updates only</div>
        </div>
      </section>

      <section className="fr-card">
        <div className="fr-card-header">
          <div>
            <h3 className="fr-card-title">Live Outreach Pipeline Summary</h3>
            <p className="fr-card-sub">All stage counts come directly from SQLite records (/api/overview/metrics).</p>
          </div>
          <button type="button" className="fr-btn fr-btn-sm" onClick={() => onNavigate("tracker")}>
            Manage Pipeline
          </button>
        </div>
        <div className="fr-row" style={{ flexWrap: "wrap", gap: 8 }}>
          {PIPELINE_LABELS.map(([key, label]) => (
            <span key={key} className="fr-pill">
              {label}: <strong style={{ marginLeft: 4 }}>{pipeline[key] ?? 0}</strong>
            </span>
          ))}
        </div>
      </section>

      <div className="fr-grid-2">
        <section className="fr-card">
          <div className="fr-card-header">
            <div>
              <h3 className="fr-card-title">Student-to-Founder Launch Checklist</h3>
              <p className="fr-card-sub">Database-backed metrics and source-linked research.</p>
            </div>
          </div>
          <div className="fr-stack">
            {steps.map((step) => (
              <div
                key={step.title}
                className="fr-between"
                style={{
                  padding: "11px 12px",
                  borderRadius: 8,
                  border: "1px solid var(--fr-border)",
                  background: step.done ? "#f8fafc" : "#ffffff",
                }}
              >
                <div style={{ flex: 1 }}>
                  <div className="fr-row" style={{ gap: 8 }}>
                    <span className={`fr-pill ${step.done ? "fr-pill-green" : "fr-pill-amber"}`}>
                      {step.done ? "Ready" : "Next"}
                    </span>
                    <strong style={{ fontSize: 13.5 }}>{step.title}</strong>
                  </div>
                  <p className="fr-card-sub" style={{ marginTop: 4 }}>
                    {step.desc}
                  </p>
                </div>
                <button
                  type="button"
                  className="fr-btn fr-btn-sm fr-btn-soft"
                  onClick={() => onNavigate(step.tab)}
                >
                  {step.actionLabel}
                </button>
              </div>
            ))}
          </div>
        </section>

        <section className="fr-card">
          <div className="fr-card-header">
            <div>
              <h3 className="fr-card-title">Recent Test Outbox Activity</h3>
              <p className="fr-card-sub">Latest fake test deliveries to the candidate’s own email.</p>
            </div>
            <button type="button" className="fr-btn fr-btn-sm" onClick={() => onNavigate("tracker")}>
              Open Tracker
            </button>
          </div>
          {testSentCount === 0 ? (
            <div className="fr-empty">
              <h4>No test emails sent yet</h4>
              <p>
                Create and review a founder draft, add your own email in My Profile, then use the fake test delivery.
              </p>
              <button type="button" className="fr-btn fr-btn-primary fr-btn-sm" onClick={() => onNavigate("matches")}>
                Explore Founder Matches
              </button>
            </div>
          ) : (
            <div className="fr-stack">
              {outbox.filter((item) => item.source === "founderreach_test").slice(0, 4).map((item) => (
                <div
                  key={item.id}
                  style={{
                    padding: "10px 12px",
                    border: "1px solid var(--fr-border)",
                    borderRadius: 8,
                    background: "var(--fr-canvas)",
                  }}
                >
                  <div className="fr-between">
                    <strong style={{ fontSize: 13 }}>{item.subject || "(No subject)"}</strong>
                    <span className="fr-pill fr-pill-violet">{item.source}</span>
                  </div>
                  <div style={{ fontSize: 12, color: "var(--fr-text-muted)", marginTop: 4 }}>
                    To: {item.recipient} · Status: {item.status}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
