export interface ProjectEntry {
  title: string;
  summary: string;
  url: string;
}

export interface StudentProfile {
  id: string;
  full_name: string;
  email: string;
  college: string;
  degree: string;
  graduation_year: string;
  city: string;
  target_roles: string[];
  preferred_sectors: string[];
  preferred_stages: string[];
  skills: string[];
  projects: ProjectEntry[];
  education_history: string[];
  experience: string[];
  certifications: string[];
  career_interests: string[];
  extraction_confidence: Record<string, number>;
  github_url: string;
  linkedin_url: string;
  portfolio_url: string;
  availability: string;
  bio: string;
  offer_pitch: string;
  tone: string;
  signature: string;
  completeness_score: number;
  missing_fields: string[];
  is_complete: boolean;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface StartupItem {
  id: string;
  name: string;
  website_url: string;
  sector: string;
  stage: string;
  city: string;
  hiring_status: string;
  target_roles: string[];
  tech_stack: string[];
  summary: string;
  hook: string;
  founder_name: string;
  founder_role: string;
  founder_email: string | null;
  founder_email_confidence: "publicly_published" | "independently_verified" | "inferred_unverified" | "unknown" | string;
  founder_linkedin: string;
  source: string;
  source_url: string;
  source_urls: string[];
  source_label: string;
  industry_tags: string[];
  contact_id: string | null;
  in_contacts: boolean;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface FounderMatchItem {
  id: string;
  profile_id: string;
  startup_id: string;
  contact_id: string | null;
  founder_id: string | null;
  score: number;
  match_breakdown: Record<string, { score: number; max: number; matched: string[] }>;
  matching_skills: string[];
  matching_projects: string[];
  missing_information: string[];
  tier: "high" | "good" | "explore" | string;
  reasons: string[];
  recommended_angle: string;
  status: "new" | "shortlisted" | "drafted" | "dismissed" | string;
  created_at?: string | null;
  updated_at?: string | null;
  startup: StartupItem | null;
  founder: FounderItem | null;
}

export interface OverviewMetrics {
  total_startups: number;
  total_founders: number;
  profile_completion: number;
  high_match_founders: number;
  emails_drafted: number;
  emails_reviewed: number;
  test_sends: number;
  outreach_pipeline: Record<string, number>;
}

export interface FounderItem {
  id: string;
  startup_id: string;
  full_name: string;
  role: string;
  background: string;
  experience: string[];
  linkedin_url: string | null;
  profile_url: string | null;
  email: string | null;
  email_confidence: "publicly_published" | "independently_verified" | "inferred_unverified" | "unknown" | string;
  email_source_url: string | null;
  source_url: string;
  source_urls: string[];
  created_at?: string | null;
  updated_at?: string | null;
  startup?: StartupItem | null;
  match?: {
    id: string;
    score: number;
    tier: string;
    status: string;
    reasons: string[];
    recommended_angle: string;
    match_breakdown: Record<string, { score: number; max: number; matched: string[] }>;
    matching_skills: string[];
    matching_projects: string[];
    missing_information: string[];
  } | null;
}

export interface FounderDraftItem {
  id: string;
  profile_id: string;
  startup_id: string;
  founder_id: string | null;
  match_id?: string | null;
  startup_name?: string | null;
  startup_website?: string | null;
  startup_source_url?: string | null;
  founder_name?: string | null;
  founder_role?: string | null;
  founder_email_confidence?: string | null;
  recipient_email: string | null;
  subject: string;
  body: string;
  facts_used: Array<{ label: string; value: string; source_url: string }>;
  missing_facts?: string[];
  needs_manual_personalization: boolean;
  reviewed: boolean;
  status: string;
  created_at: string | null;
  updated_at: string | null;
}

export interface TestOutboxEmail {
  id: string;
  sender: string;
  recipient: string;
  subject: string;
  body: string;
  source: string;
  contact_id: string | null;
  draft_id: string | null;
  queue_id: string | null;
  provider_msg_id: string;
  status: string;
  created_at?: string | null;
}

export interface ContactItem {
  id: string;
  email: string;
  creator_name: string | null;
  business_name: string | null;
  website_url: string | null;
  source: string;
  provenance: string | null;
  notes: string | null;
  personalization: string | null;
  lead_category: string | null;
  tags: string[];
  custom_fields: Record<string, unknown>;
  status: string;
  auto_reply_override: string | null;
  deleted_at: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface DraftItem {
  id: string;
  contact_id: string;
  subject: string;
  body: string;
  ai_provider: string | null;
  ai_model: string | null;
  warnings: string[];
  source: string | null;
  rejected: boolean;
  approved: boolean;
  approved_at: string | null;
  created_at: string | null;
  updated_at: string | null;
  error_code?: string | null;
}

export interface TemplateItem {
  id: string;
  name: string;
  subject_template: string;
  body_template: string;
  created_at: string | null;
}

export interface CampaignStep {
  subject: string;
  body: string;
  purpose: string;
}

export interface CampaignItem {
  id: string;
  name: string;
  goal: string | null;
  target_tags: string | null;
  step_1_draft: CampaignStep;
  step_2_draft: CampaignStep;
  step_3_draft: CampaignStep;
  status: string;
  contacts_count: number;
  sent_count: number;
  stopped_count: number;
  created_at: string | null;
  updated_at: string | null;
}

export interface QueueItem {
  id: string;
  contact_id: string;
  contact_email?: string | null;
  contact_name?: string | null;
  draft_id: string;
  draft_subject?: string | null;
  sequence_num: number;
  scheduled_at: string | null;
  status: string;
  policy_block_reasons: string[];
  last_attempt_error_code?: string | null;
  last_attempt_error_detail?: string | null;
  attempt_count?: number;
}

export interface FollowUpItem {
  id: string;
  contact_id: string;
  contact_email: string | null;
  contact_name: string | null;
  draft_id: string | null;
  pending_draft_id: string | null;
  pending_draft?: {
    id: string;
    subject: string;
    body: string;
    approved: boolean;
    warnings: string[];
  } | null;
  sequence_num: number;
  due_at: string | null;
  status: string;
  stop_reason: string | null;
}

export interface ReplyItem {
  id: string;
  contact_id: string;
  contact_email: string | null;
  received_at: string | null;
  classified_as: string;
  intent: string | null;
  raw_summary: string | null;
  external_message_id: string | null;
  archived_at: string | null;
}

export interface SettingsData {
  gmail_user: string;
  email_transport: "smtp" | "gmail_api" | string;
  gmail_app_password_configured: boolean;
  gmail_api_configured: boolean;
  report_recipient: string;
  groq_keys_count: number;
  groq_keys_fingerprints: string[];
  gemini_keys_count: number;
  gemini_keys_fingerprints: string[];
  daily_send_cap: number;
  hourly_send_cap: number;
  send_delay_s: number;
  auto_process_enabled: boolean;
  auto_process_queue_interval_seconds: number;
  auto_process_followup_interval_seconds: number;
  followup_interval_days: number;
  max_followups_per_lead: number;
  campaign_context: string;
  sender_name: string;
  sender_role: string;
  sender_offer: string;
  sender_tone: string;
  sender_signature: string;
  groq_model: string;
  gemini_model: string;
  follow_up_template_1: string;
  follow_up_template_2: string;
  blocked_domains: string;
  send_window_start: string;
  send_window_end: string;
  send_timezone: string;
  warm_up_mode: boolean;
  warm_up_start_date: string;
  warm_up_current_limit: number;
  imap_fetch_interval_minutes: number;
  auto_reply_enabled: boolean;
  auto_reply_mode: "propose" | "autonomous" | string;
  auto_reply_daily_cap: number;
  auto_reply_min_gap_minutes: number;
  auto_reply_safe_intents: string;
  dry_run: boolean;
  test_only_mode: boolean;
  live_send_allowed: boolean;
  canary_verified: boolean;
  sender_readiness: string;
  mode: string;
}

export type NavTabId =
  | "overview"
  | "profile"
  | "discover"
  | "matches"
  | "founders"
  | "studio"
  | "tracker"
  | "database"
  | "settings";
