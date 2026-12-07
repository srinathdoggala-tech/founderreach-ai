import { useCallback, useEffect, useMemo, useState } from "react";
import {
  fetchAudit,
  fetchAutoReplyPending,
  fetchCampaigns,
  fetchContacts,
  fetchConversations,
  fetchDrafts,
  fetchFollowups,
  fetchHealth,
  fetchFounderDrafts,
  fetchFounders,
  fetchMatches,
  fetchOutbox,
  fetchOverviewMetrics,
  fetchProfile,
  fetchProviderHealth,
  fetchQueue,
  fetchReplies,
  fetchSettings,
  fetchStartups,
  fetchSuppressions,
  fetchTemplates,
} from "./api/client";
import type {
  CampaignItem,
  ContactItem,
  DraftItem,
  FounderDraftItem,
  FounderItem,
  FollowUpItem,
  FounderMatchItem,
  NavTabId,
  OverviewMetrics,
  QueueItem,
  ReplyItem,
  SettingsData,
  StartupItem,
  StudentProfile,
  TemplateItem,
  TestOutboxEmail,
} from "./api/types";
import { DatabasePanel } from "./features/database/DatabasePanel";
import { DiscoverStartupsPanel } from "./features/discover/DiscoverStartupsPanel";
import { AssistantWidget } from "./features/floating-assistant/AssistantWidget";
import { FounderProfilesPanel } from "./features/founders/FounderProfilesPanel";
import { SidebarLayout, type NavItemConfig } from "./features/layout/SidebarLayout";
import { FounderMatchesPanel } from "./features/matches/FounderMatchesPanel";
import { OverviewPanel } from "./features/overview/OverviewPanel";
import { MyProfilePanel } from "./features/profile/MyProfilePanel";
import { SettingsPanel } from "./features/settings/SettingsPanel";
import { FounderEmailStudioPanel } from "./features/studio/FounderEmailStudioPanel";
import { FounderOutreachTrackerPanel } from "./features/tracker/FounderOutreachTrackerPanel";

export function App() {
  const [activeTab, setActiveTab] = useState<NavTabId>("overview");
  const [backendHealthy, setBackendHealthy] = useState(true);
  const [toast, setToast] = useState<{ text: string; isError: boolean } | null>(null);

  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [overviewMetrics, setOverviewMetrics] = useState<OverviewMetrics | null>(null);
  const [startups, setStartups] = useState<StartupItem[]>([]);
  const [matches, setMatches] = useState<FounderMatchItem[]>([]);
  const [founders, setFounders] = useState<FounderItem[]>([]);
  const [founderDrafts, setFounderDrafts] = useState<FounderDraftItem[]>([]);
  const [contacts, setContacts] = useState<ContactItem[]>([]);
  const [drafts, setDrafts] = useState<DraftItem[]>([]);
  const [templates, setTemplates] = useState<TemplateItem[]>([]);
  const [campaigns, setCampaigns] = useState<CampaignItem[]>([]);
  const [outbox, setOutbox] = useState<TestOutboxEmail[]>([]);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [followups, setFollowups] = useState<FollowUpItem[]>([]);
  const [replies, setReplies] = useState<ReplyItem[]>([]);
  const [conversations, setConversations] = useState<Array<Record<string, unknown>>>([]);
  const [autoReplyPending, setAutoReplyPending] = useState<Array<Record<string, unknown>>>([]);
  const [suppressions, setSuppressions] = useState<
    Array<{ id: string; email: string; reason: string; source: string; created_at: string | null }>
  >([]);
  const [audit, setAudit] = useState<
    Array<{
      id: string;
      event_type: string;
      entity_type: string | null;
      entity_id: string | null;
      actor: string;
      payload: Record<string, unknown> | null;
      created_at: string | null;
    }>
  >([]);
  const [providerHealth, setProviderHealth] = useState<
    Array<{
      id: string;
      provider: string;
      status: string;
      last_checked: string | null;
      error_code: string | null;
      details: string | null;
    }>
  >([]);
  const [settings, setSettings] = useState<SettingsData | null>(null);

  const [studioContactId, setStudioContactId] = useState("");
  const [studioDraftId, setStudioDraftId] = useState("");
  const [trackerSubTab, setTrackerSubTab] = useState<
    "outbox" | "queue" | "followups" | "replies" | "conversations" | "auto_reply" | undefined
  >(undefined);

  const notify = useCallback((text: string, isError = false) => {
    setToast({ text, isError });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 4800);
    return () => window.clearTimeout(id);
  }, [toast]);

  const refreshAll = useCallback(async () => {
    try {
      const [
        healthRes,
        settingsRes,
        overviewRes,
        profileRes,
        startupsRes,
        matchesRes,
        foundersRes,
        founderDraftsRes,
        contactsRes,
        draftsRes,
        templatesRes,
        campaignsRes,
        outboxRes,
        queueRes,
        followupsRes,
        repliesRes,
        conversationsRes,
        autoReplyRes,
        suppressionsRes,
        auditRes,
        healthProvidersRes,
      ] = await Promise.all([
        fetchHealth().catch(() => ({ status: "error" })),
        fetchSettings().catch(() => null),
        fetchOverviewMetrics().catch(() => null),
        fetchProfile().catch(() => null),
        fetchStartups({ page_size: 250 }).catch(() => ({ items: [] })),
        fetchMatches({ page_size: 250 }).catch(() => ({ items: [] })),
        fetchFounders({ page_size: 250 }).catch(() => ({ items: [] })),
        fetchFounderDrafts().catch(() => ({ items: [] })),
        fetchContacts().catch(() => ({ items: [] })),
        fetchDrafts().catch(() => ({ items: [] })),
        fetchTemplates().catch(() => ({ items: [] })),
        fetchCampaigns().catch(() => ({ items: [] })),
        fetchOutbox().catch(() => ({ items: [] })),
        fetchQueue().catch(() => ({ items: [] })),
        fetchFollowups().catch(() => ({ items: [] })),
        fetchReplies(true).catch(() => ({ items: [] })),
        fetchConversations().catch(() => ({ items: [] })),
        fetchAutoReplyPending().catch(() => ({ items: [] })),
        fetchSuppressions().catch(() => ({ items: [] })),
        fetchAudit(120).catch(() => ({ items: [] })),
        fetchProviderHealth().catch(() => ({ items: [] })),
      ]);

      setBackendHealthy(healthRes.status === "ok");
      if (settingsRes) setSettings(settingsRes);
      if (overviewRes) setOverviewMetrics(overviewRes);
      if (profileRes) setProfile(profileRes);
      setStartups(startupsRes.items || []);
      setMatches(matchesRes.items || []);
      setFounders(foundersRes.items || []);
      setFounderDrafts(founderDraftsRes.items || []);
      setContacts(contactsRes.items || []);
      setDrafts(draftsRes.items || []);
      setTemplates(templatesRes.items || []);
      setCampaigns(campaignsRes.items || []);
      setOutbox(outboxRes.items || []);
      setQueue(queueRes.items || []);
      setFollowups(followupsRes.items || []);
      setReplies(repliesRes.items || []);
      setConversations(conversationsRes.items || []);
      setAutoReplyPending(autoReplyRes.items || []);
      setSuppressions(suppressionsRes.items || []);
      setAudit(auditRes.items || []);
      setProviderHealth(healthProvidersRes.items || []);
    } catch {
      setBackendHealthy(false);
    }
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const navItems: NavItemConfig[] = useMemo(
    () => [
      {
        id: "overview",
        label: "Overview",
        subtitle: "Funnel health, quick onboarding, and test-send safety status",
      },
      {
        id: "profile",
        label: "My Profile",
        subtitle: "Student skills, target internship roles, and proof-of-work pitch",
        count: profile?.completeness_score ? undefined : undefined,
      },
      {
        id: "discover",
        label: "Discover Startups",
        subtitle: "Curated Indian startups across Bengaluru, Mumbai, Delhi NCR, Hyderabad & Pune",
        count: startups.length,
      },
      {
        id: "matches",
        label: "Founder Matches",
        subtitle: "Deterministic fit scoring with transparent reasons and outreach angles",
        count: matches.filter((m) => m.status !== "dismissed").length,
      },
      {
        id: "founders",
        label: "Founder Profiles",
        subtitle: "Sourced founder records and explicit contact confidence",
        count: founders.length,
      },
      {
        id: "studio",
        label: "Email Studio",
        subtitle: "Editable drafts with fact provenance and fake test delivery",
        count: founderDrafts.length,
      },
      {
        id: "tracker",
        label: "Outreach Tracker",
        subtitle: "Manual status history and test-only delivery pipeline",
        count: matches.length,
      },
      {
        id: "database",
        label: "Database",
        subtitle: "Bulk founder CSV import, audit logs, suppressions, and health checks",
      },
      {
        id: "settings",
        label: "Settings",
        subtitle: "Test-only transport lock, caps, sending windows, and optional AI keys",
      },
    ],
    [profile, startups.length, matches, founders.length, founderDrafts.length],
  );

  const openFounderDraftInStudio = (draftId: string) => {
    setStudioDraftId(draftId);
    setActiveTab("studio");
  };

  return (
    <>
      <SidebarLayout
        navItems={navItems}
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          if (tab !== "tracker") setTrackerSubTab(undefined);
        }}
        settings={settings}
        backendHealthy={backendHealthy}
      >
        {activeTab === "overview" && (
          <OverviewPanel
            profile={profile}
            metrics={overviewMetrics}
            startups={startups}
            matches={matches}
            founders={founders}
            founderDrafts={founderDrafts}
            outbox={outbox}
            onNavigate={setActiveTab}
            onRefresh={refreshAll}
            onNotify={notify}
          />
        )}

        {activeTab === "profile" && (
          <MyProfilePanel
            profile={profile}
            onRefresh={refreshAll}
            onNavigate={setActiveTab}
            onNotify={notify}
          />
        )}

        {activeTab === "discover" && (
          <DiscoverStartupsPanel
            startups={startups}
            onRefresh={refreshAll}
            onNavigate={setActiveTab}
            onNotify={notify}
          />
        )}

        {activeTab === "matches" && (
          <FounderMatchesPanel
            profile={profile}
            startups={startups}
            matches={matches}
            onRefresh={refreshAll}
            onOpenDraftInStudio={openFounderDraftInStudio}
            onNavigate={setActiveTab}
            onNotify={notify}
          />
        )}

        {activeTab === "founders" && (
          <FounderProfilesPanel
            founders={founders}
            startups={startups}
            onRefresh={refreshAll}
            onOpenDraftInStudio={openFounderDraftInStudio}
            onNotify={notify}
          />
        )}

        {activeTab === "studio" && (
          <FounderEmailStudioPanel
            drafts={founderDrafts}
            startups={startups}
            profile={profile}
            focusedDraftId={studioDraftId}
            onRefresh={refreshAll}
            onNotify={notify}
            onNavigateMatches={() => setActiveTab("matches")}
          />
        )}

        {activeTab === "tracker" && (
          <FounderOutreachTrackerPanel
            matches={matches}
            outbox={outbox}
            onRefresh={refreshAll}
            onNotify={notify}
          />
        )}

        {activeTab === "database" && (
          <DatabasePanel
            suppressions={suppressions}
            audit={audit}
            providerHealth={providerHealth}
            onRefresh={refreshAll}
            onNotify={notify}
          />
        )}

        {activeTab === "settings" && (
          <SettingsPanel
            settings={settings}
            onRefresh={refreshAll}
            onNotify={notify}
          />
        )}
      </SidebarLayout>

      {toast && (
        <div className={`fr-toast ${toast.isError ? "error" : ""}`} role="status">
          {toast.text}
        </div>
      )}

      <AssistantWidget />
    </>
  );
}

export default App;
