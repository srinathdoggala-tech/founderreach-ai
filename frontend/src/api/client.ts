import type {
  CampaignItem,
  ContactItem,
  DraftItem,
  FollowUpItem,
  FounderDraftItem,
  FounderItem,
  FounderMatchItem,
  OverviewMetrics,
  QueueItem,
  ReplyItem,
  SettingsData,
  StartupItem,
  StudentProfile,
  TemplateItem,
  TestOutboxEmail,
} from "./types";

const rawApiUrl = import.meta.env.VITE_API_URL;
const BASE_URL = (
  rawApiUrl !== undefined && rawApiUrl !== ""
    ? rawApiUrl
    : import.meta.env.DEV
      ? "http://localhost:8000"
      : ""
).replace(/\/+$/, "");

export function getApiBaseUrl(): string {
  return BASE_URL;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${BASE_URL}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
    ...init,
  });
  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { detail: text };
    }
  }
  if (!response.ok) {
    const errObj = data as { detail?: unknown; message?: string } | null;
    let message = `Request failed (${response.status})`;
    if (typeof errObj?.detail === "string") {
      message = errObj.detail;
    } else if (errObj?.detail && typeof errObj.detail === "object") {
      const detail = errObj.detail as { message?: string; reason?: string; blocked?: string[] };
      if (detail.message) {
        message = detail.message;
      } else if (Array.isArray(detail.blocked) && detail.blocked.length > 0) {
        message = `Blocked: ${detail.blocked.join(", ")}`;
      } else if (detail.reason) {
        message = detail.reason;
      }
    } else if (errObj?.message) {
      message = errObj.message;
    }
    throw new Error(message);
  }
  return data as T;
}

// Overview Metrics
export const fetchOverviewMetrics = () => request<OverviewMetrics>("/api/overview/metrics");

// Health & Settings
export const fetchHealth = () => request<{ status: string }>("/api/health");
export const fetchSettings = () => request<SettingsData>("/api/settings");
export const updateSettings = (payload: Record<string, unknown>) =>
  request<SettingsData>("/api/settings", { method: "POST", body: JSON.stringify(payload) });
export const verifyTestTransport = () =>
  request<{ readiness: string; test_only?: boolean; error_code?: string; error_detail?: string }>(
    "/api/settings/verify-smtp",
    { method: "POST" },
  );
export const sendTestCanary = (force = true) =>
  request<{ status: string; nonce?: string; message_id?: string; sender_identity?: string }>(
    `/api/canary/send${force ? "?force=true" : ""}`,
    { method: "POST" },
  );

// Profile
export const fetchProfile = () => request<StudentProfile>("/api/profile");
export const updateProfile = (payload: Partial<StudentProfile>) =>
  request<StudentProfile>("/api/profile", { method: "PUT", body: JSON.stringify(payload) });
export const parseResume = async (file: File): Promise<{ fields: Partial<StudentProfile>; confidence: Record<string, number> }> => {
  const form = new FormData();
  form.append("file", file);
  const response = await fetch(`${BASE_URL}/api/profile/resume/parse`, { method: "POST", body: form });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof data?.detail === "string" ? data.detail : `Resume parsing failed (${response.status})`);
  return data as { fields: Partial<StudentProfile>; confidence: Record<string, number> };
};
export const loadSampleProfile = () =>
  request<StudentProfile>("/api/profile/sample", { method: "POST" });

// Startups Discovery
export const fetchStartups = (params?: {
  q?: string;
  sector?: string;
  stage?: string;
  city?: string;
  hiring_status?: string;
  page?: number;
  page_size?: number;
  sort_by?: "name" | "city" | "sector" | "stage" | "created_at";
  sort_dir?: "asc" | "desc";
}) => {
  const qs = new URLSearchParams();
  if (params?.q) qs.set("q", params.q);
  if (params?.sector) qs.set("sector", params.sector);
  if (params?.stage) qs.set("stage", params.stage);
  if (params?.city) qs.set("city", params.city);
  if (params?.hiring_status) qs.set("hiring_status", params.hiring_status);
  if (params?.page) qs.set("page", String(params.page));
  if (params?.page_size) qs.set("page_size", String(params.page_size));
  if (params?.sort_by) qs.set("sort_by", params.sort_by);
  if (params?.sort_dir) qs.set("sort_dir", params.sort_dir);
  const query = qs.toString();
  return request<{
    items: StartupItem[];
    total: number;
    total_all: number;
    sectors: string[];
    stages: string[];
    cities: string[];
  }>(`/api/startups${query ? `?${query}` : ""}`);
};
export const createStartup = (payload: Record<string, unknown>) =>
  request<StartupItem>("/api/startups", { method: "POST", body: JSON.stringify(payload) });
export const seedStartups = () =>
  request<{
    added: number;
    founders_added?: number;
    removed_legacy?: number;
    existing: number;
    total: number;
  }>("/api/startups/seed", { method: "POST" });
export const fetchFounders = (params?: {
  q?: string;
  startup_id?: string;
  email_confidence?: string;
  page?: number;
  page_size?: number;
}) => {
  const qs = new URLSearchParams();
  if (params?.q) qs.set("q", params.q);
  if (params?.startup_id) qs.set("startup_id", params.startup_id);
  if (params?.email_confidence) qs.set("email_confidence", params.email_confidence);
  if (params?.page) qs.set("page", String(params.page));
  if (params?.page_size) qs.set("page_size", String(params.page_size));
  const query = qs.toString();
  return request<{ items: FounderItem[]; total: number; page?: number; page_size?: number }>(
    `/api/startups/founders${query ? `?${query}` : ""}`,
  );
};
export const createFounder = (startupId: string, payload: Record<string, unknown>) =>
  request<FounderItem>(`/api/startups/${startupId}/founders`, { method: "POST", body: JSON.stringify(payload) });
export const patchFounder = (founderId: string, payload: Record<string, unknown>) =>
  request<FounderItem>(`/api/startups/founders/${founderId}`, { method: "PATCH", body: JSON.stringify(payload) });
export const importStartupsCsv = async (file: File): Promise<{ added: number; skipped: number }> => {
  const form = new FormData();
  form.append("file", file);
  const response = await fetch(`${BASE_URL}/api/startups/import.csv`, { method: "POST", body: form });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof data?.detail === "string" ? data.detail : `CSV import failed (${response.status})`);
  return data as { added: number; skipped: number };
};
export const downloadStartupsCsv = async () => {
  const response = await fetch(`${BASE_URL}/api/startups/export.csv`);
  if (!response.ok) throw new Error(`CSV export failed (${response.status})`);
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "founderreach-startups.csv";
  link.click();
  URL.revokeObjectURL(url);
};
export const convertStartupToContact = (startupId: string) =>
  request<{ created: boolean; startup: StartupItem; contact: { id: string; email: string } }>(
    `/api/startups/${startupId}/to-contact`,
    { method: "POST" },
  );
export const deleteStartup = (startupId: string) =>
  request<{ deleted: boolean; id: string }>(`/api/startups/${startupId}`, { method: "DELETE" });

// Deterministic Founder Matching
export const fetchMatches = (params?: {
  tier?: string;
  status?: string;
  industry?: string;
  city?: string;
  stage?: string;
  page?: number;
  page_size?: number;
}) => {
  const qs = new URLSearchParams();
  if (params?.tier) qs.set("tier", params.tier);
  if (params?.status) qs.set("status", params.status);
  if (params?.industry) qs.set("industry", params.industry);
  if (params?.city) qs.set("city", params.city);
  if (params?.stage) qs.set("stage", params.stage);
  if (params?.page) qs.set("page", String(params.page));
  if (params?.page_size) qs.set("page_size", String(params.page_size));
  const query = qs.toString();
  return request<{ items: FounderMatchItem[]; total: number; page?: number; page_size?: number }>(
    `/api/matches${query ? `?${query}` : ""}`,
  );
};
export const recomputeMatches = () =>
  request<{ items: FounderMatchItem[]; total: number }>("/api/matches/recompute", { method: "POST" });
export const patchMatch = (matchId: string, status: string, note = "") =>
  request<FounderMatchItem>(`/api/matches/${matchId}`, {
    method: "PATCH",
    body: JSON.stringify({ status, note }),
  });
export const fetchMatchHistory = (matchId: string) =>
  request<{ items: Array<{ id: string; from_status: string; to_status: string; note: string; changed_by: string; created_at: string | null }>; total: number }>(
    `/api/matches/${matchId}/history`,
  );
export const createDraftFromMatch = (matchId: string) =>
  request<{ match: FounderMatchItem; draft: FounderDraftItem }>(
    `/api/matches/${matchId}/draft`,
    { method: "POST", body: JSON.stringify({}) },
  );
export const fetchFounderDrafts = () =>
  request<{ items: FounderDraftItem[]; total: number }>("/api/matches/founder-drafts");
export const updateFounderDraft = (draftId: string, payload: { subject: string; body: string; reviewed?: boolean }) =>
  request<FounderDraftItem>(`/api/matches/founder-drafts/${draftId}`, { method: "PATCH", body: JSON.stringify(payload) });
export const regenerateFounderDraft = (draftId: string) =>
  request<FounderDraftItem>(`/api/matches/founder-drafts/${draftId}/regenerate`, { method: "POST" });
export const testSendFounderDraft = (draftId: string, testRecipient?: string) =>
  request<{ status: string; recipient: string; provider_msg_id: string; draft: FounderDraftItem }>(
    `/api/matches/founder-drafts/${draftId}/test-send`,
    {
      method: "POST",
      body: JSON.stringify(testRecipient?.trim() ? { test_recipient: testRecipient.trim() } : {}),
    },
  );

// Contacts (Founder Profiles)
export const fetchContacts = (tag?: string) =>
  request<{ items: ContactItem[]; total: number }>(
    `/api/contacts${tag ? `?tag=${encodeURIComponent(tag)}` : ""}`,
  );
export const fetchDeletedContacts = () =>
  request<{ items: ContactItem[]; total: number }>("/api/contacts/recently-deleted");
export const createContact = (payload: Record<string, unknown>) =>
  request<ContactItem>("/api/contacts", { method: "POST", body: JSON.stringify(payload) });
export const patchContact = (contactId: string, payload: Record<string, unknown>) =>
  request<ContactItem>(`/api/contacts/${contactId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
export const deleteContact = (contactId: string) =>
  request<{ deleted: boolean }>(`/api/contacts/${contactId}`, { method: "DELETE" });
export const restoreContact = (contactId: string) =>
  request<ContactItem>(`/api/contacts/${contactId}/restore`, { method: "POST" });

// Import
export const previewImport = (payload: {
  format: string;
  content?: string;
  rows?: Record<string, unknown>[];
  filename?: string;
}) =>
  request<{
    batch_id_temp: string;
    rows: Array<{
      row_num: number;
      email: string;
      status: string;
      reason: string | null;
      parsed_data: Record<string, unknown>;
    }>;
    summary: {
      accepted: number;
      restored: number;
      rejected: number;
      duplicate: number;
      suppressed: number;
      total: number;
    };
  }>("/api/import/preview", { method: "POST", body: JSON.stringify(payload) });

export const commitImport = (payload: { batch_id_temp: string }) =>
  request<{ batch_id: string; summary: Record<string, number>; contact_ids: string[] }>(
    "/api/import/commit",
    { method: "POST", body: JSON.stringify(payload) },
  );

// Drafts, Templates & Campaigns
export const fetchDrafts = () => request<{ items: DraftItem[]; total: number }>("/api/drafts");
export const createDraft = (payload: { contact_id: string; subject: string; body: string }) =>
  request<DraftItem>("/api/drafts", { method: "POST", body: JSON.stringify(payload) });
export const patchDraft = (draftId: string, payload: { subject?: string; body?: string }) =>
  request<DraftItem>(`/api/drafts/${draftId}`, { method: "PATCH", body: JSON.stringify(payload) });
export const generateDraft = (payload: {
  contact_id: string;
  provider?: string;
  tone?: string;
  length?: string;
  instruction?: string;
}) => request<DraftItem>("/api/drafts/generate", { method: "POST", body: JSON.stringify(payload) });
export const generateBulkDrafts = (payload: Record<string, unknown>) =>
  request<{ job_id: string; status: string; total: number }>("/api/drafts/generate-bulk", {
    method: "POST",
    body: JSON.stringify(payload),
  });
export const fetchBulkStatus = (jobId: string) =>
  request<{
    job_id: string;
    status: string;
    total: number;
    completed: number;
    generated: number;
    failed: number;
    skipped: number;
    errors: string[];
  }>(`/api/drafts/bulk-status/${jobId}`);
export const approveDraft = (draftId: string, sequence_num?: number) =>
  request<Record<string, unknown>>(`/api/drafts/${draftId}/approve`, {
    method: "POST",
    body: JSON.stringify(sequence_num ? { sequence_num } : {}),
  });
export const approveBulkDrafts = (draftIds: string[]) =>
  request<{ approved: number; queued: number }>("/api/drafts/approve-bulk", {
    method: "POST",
    body: JSON.stringify({ draft_ids: draftIds }),
  });
export const generateSubjectVariants = (draftId: string) =>
  request<{ variants: string[]; error_code?: string }>(`/api/drafts/${draftId}/subject-variants`, {
    method: "POST",
  });

export const fetchTemplates = () => request<{ items: TemplateItem[]; total: number }>("/api/templates");
export const createTemplate = (payload: { name: string; subject_template: string; body_template: string }) =>
  request<TemplateItem>("/api/templates", { method: "POST", body: JSON.stringify(payload) });
export const seedTemplates = () =>
  request<{ added: number; total: number }>("/api/templates/seed", { method: "POST" });

export const fetchCampaigns = () => request<{ items: CampaignItem[]; total: number }>("/api/campaigns");
export const createCampaign = (payload: { name: string; goal: string; target_tags?: string; provider?: string }) =>
  request<CampaignItem>("/api/campaigns", { method: "POST", body: JSON.stringify(payload) });
export const patchCampaign = (campaignId: string, payload: Record<string, unknown>) =>
  request<CampaignItem>(`/api/campaigns/${campaignId}`, { method: "PATCH", body: JSON.stringify(payload) });
export const activateCampaign = (campaignId: string) =>
  request<{ status: string; contacts_count: number; drafts_created: number }>(
    `/api/campaigns/${campaignId}/activate`,
    { method: "POST" },
  );

// Queue, Test Outbox, Followups, Replies, Conversations, Auto-Reply
export const fetchOutbox = () => request<{ items: TestOutboxEmail[]; total: number }>("/api/send/outbox");
export const clearOutbox = () => request<{ cleared: number }>("/api/send/outbox", { method: "DELETE" });

export const fetchQueue = () => request<{ items: QueueItem[]; total: number }>("/api/queue");
export const processQueue = () => request<Record<string, number>>("/api/queue/process", { method: "POST" });

export const fetchFollowups = () => request<{ items: FollowUpItem[]; total: number }>("/api/followups");
export const approveFollowup = (sequenceId: string) =>
  request<Record<string, unknown>>(`/api/followups/${sequenceId}/approve-draft`, { method: "POST" });
export const processFollowups = () => request<Record<string, number>>("/api/followups/process", { method: "POST" });

export const fetchReplies = (includeArchived = false) =>
  request<{ items: ReplyItem[]; total: number }>(`/api/replies?include_archived=${includeArchived}`);
export const createReply = (payload: { contact_id: string; classified_as: string; raw_summary?: string }) =>
  request<ReplyItem>("/api/replies", { method: "POST", body: JSON.stringify(payload) });
export const simulateReply = (payload: {
  contact_id: string;
  preset: string;
  subject?: string;
  body?: string;
}) => request<ReplyItem>("/api/replies/simulate", { method: "POST", body: JSON.stringify(payload) });
export const fetchImapReplies = () => request<Record<string, unknown>>("/api/replies/fetch", { method: "POST" });
export const archiveReply = (replyId: string) =>
  request<ReplyItem>(`/api/replies/${replyId}/archive`, { method: "POST" });
export const restoreReply = (replyId: string) =>
  request<ReplyItem>(`/api/replies/${replyId}/restore`, { method: "POST" });
export const deleteReply = (replyId: string) =>
  request<{ deleted: boolean }>(`/api/replies/${replyId}`, { method: "DELETE" });

export const fetchConversations = () =>
  request<{ items: Array<Record<string, unknown>>; total: number }>("/api/conversations");
export const fetchConversation = (contactId: string) =>
  request<{
    contact: Record<string, unknown>;
    messages: Array<{
      id: string;
      direction: string;
      subject: string | null;
      body: string;
      source: string;
      auto_sent: boolean;
      occurred_at: string;
    }>;
  }>(`/api/conversations/${contactId}`);
export const generateConversationReply = (
  contactId: string,
  payload: { provider?: string; instruction?: string; language?: string },
) =>
  request<{ subject: string; body: string; reasoning_summary: string; provider: string; model: string }>(
    `/api/conversations/${contactId}/generate-reply`,
    { method: "POST", body: JSON.stringify(payload) },
  );
export const sendConversationReply = (contactId: string, payload: { subject: string; body: string }) =>
  request<Record<string, unknown>>(`/api/conversations/${contactId}/send`, {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const fetchAutoReplyPending = () =>
  request<{ items: Array<Record<string, unknown>>; total: number }>("/api/auto-reply/pending");
export const approveAutoReplyProposal = (draftId: string) =>
  request<Record<string, unknown>>(`/api/auto-reply/approve/${draftId}`, { method: "POST" });
export const rejectAutoReplyProposal = (draftId: string) =>
  request<Record<string, unknown>>(`/api/auto-reply/reject/${draftId}`, { method: "POST" });

// Suppressions, Audit, Health
export const fetchSuppressions = () =>
  request<{
    items: Array<{ id: string; email: string; reason: string; source: string; created_at: string | null }>;
    total: number;
  }>("/api/suppressions");
export const createSuppression = (payload: { email: string; reason: string }) =>
  request<Record<string, unknown>>("/api/suppressions", { method: "POST", body: JSON.stringify(payload) });
export const deleteSuppression = (suppressionId: string) =>
  request<{ deleted: boolean }>(`/api/suppressions/${suppressionId}`, { method: "DELETE" });

export const fetchAudit = (limit = 100) =>
  request<{
    items: Array<{
      id: string;
      event_type: string;
      entity_type: string | null;
      entity_id: string | null;
      actor: string;
      payload: Record<string, unknown> | null;
      created_at: string | null;
    }>;
    total: number;
  }>(`/api/audit?limit=${limit}`);

export const fetchProviderHealth = () =>
  request<{
    items: Array<{
      id: string;
      provider: string;
      status: string;
      last_checked: string | null;
      error_code: string | null;
      details: string | null;
    }>;
    total: number;
  }>("/api/provider-health");
