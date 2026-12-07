import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { sendTestCanary, updateSettings, verifyTestTransport } from "../../api/client";
import type { SettingsData } from "../../api/types";

interface SettingsPanelProps {
  settings: SettingsData | null;
  onRefresh: () => Promise<void>;
  onNotify: (message: string, isError?: boolean) => void;
}

export function SettingsPanel({ settings, onRefresh, onNotify }: SettingsPanelProps) {
  const [gmailUser, setGmailUser] = useState("");
  const [dryRun, setDryRun] = useState(true);
  const [dailyCap, setDailyCap] = useState(50);
  const [hourlyCap, setHourlyCap] = useState(10);
  const [sendDelayS, setSendDelayS] = useState(0);
  const [windowStart, setWindowStart] = useState("00:00");
  const [windowEnd, setWindowEnd] = useState("23:59");
  const [timezoneName, setTimezoneName] = useState("Asia/Kolkata");
  const [warmUpMode, setWarmUpMode] = useState(false);
  const [blockedDomains, setBlockedDomains] = useState("");
  const [followupDays, setFollowupDays] = useState(3);
  const [maxFollowups, setMaxFollowups] = useState(2);
  const [autoReplyEnabled, setAutoReplyEnabled] = useState(false);
  const [autoReplyMode, setAutoReplyMode] = useState("propose");
  const [groqKeysInput, setGroqKeysInput] = useState("");
  const [geminiKeysInput, setGeminiKeysInput] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!settings) return;
    setGmailUser(settings.gmail_user || "");
    setDryRun(settings.dry_run);
    setDailyCap(settings.daily_send_cap);
    setHourlyCap(settings.hourly_send_cap);
    setSendDelayS(settings.send_delay_s);
    setWindowStart(settings.send_window_start);
    setWindowEnd(settings.send_window_end);
    setTimezoneName(settings.send_timezone);
    setWarmUpMode(settings.warm_up_mode);
    setBlockedDomains(settings.blocked_domains || "");
    setFollowupDays(settings.followup_interval_days);
    setMaxFollowups(settings.max_followups_per_lead);
    setAutoReplyEnabled(settings.auto_reply_enabled);
    setAutoReplyMode(settings.auto_reply_mode || "propose");
  }, [settings]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        gmail_user: gmailUser,
        dry_run: dryRun,
        daily_send_cap: Number(dailyCap),
        hourly_send_cap: Number(hourlyCap),
        send_delay_s: Number(sendDelayS),
        send_window_start: windowStart,
        send_window_end: windowEnd,
        send_timezone: timezoneName,
        warm_up_mode: warmUpMode,
        blocked_domains: blockedDomains,
        followup_interval_days: Number(followupDays),
        max_followups_per_lead: Number(maxFollowups),
        auto_reply_enabled: autoReplyEnabled,
        auto_reply_mode: autoReplyMode,
        test_only_mode: true,
      };
      if (groqKeysInput.trim()) payload.groq_keys = groqKeysInput;
      if (geminiKeysInput.trim()) payload.gemini_keys = geminiKeysInput;
      await updateSettings(payload);
      setGroqKeysInput("");
      setGeminiKeysInput("");
      await onRefresh();
      onNotify("Settings saved securely to local SQLite.");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to save settings", true);
    } finally {
      setSaving(false);
    }
  };

  const handleVerify = async () => {
    try {
      const res = await verifyTestTransport();
      await onRefresh();
      onNotify(`Test transport verified (${res.readiness}).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Verification failed", true);
    }
  };

  const handleCanary = async () => {
    try {
      const res = await sendTestCanary(true);
      await onRefresh();
      if (res.status === "success") {
        onNotify("Test canary delivered cleanly into Test Outbox.");
      } else {
        onNotify(`Canary returned status: ${res.status}`, true);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Canary test send failed", true);
    }
  };

  return (
    <div className="fr-stack">
      <div className="fr-banner">
        <div>
          <strong>Hard Test-Send-Only Safety Lock Active:</strong> Real Gmail SMTP and Gmail API sends are physically
          disabled (`test_only_mode = true`). Outbound mail only writes to `test_outbox_emails`.
        </div>
        <div className="fr-row">
          <button type="button" className="fr-btn fr-btn-sm" onClick={handleVerify}>
            Verify Test Outbox
          </button>
          <button type="button" className="fr-btn fr-btn-primary fr-btn-sm" onClick={handleCanary}>
            Send Test Canary
          </button>
        </div>
      </div>

      <form className="fr-stack" onSubmit={handleSave}>
        <section className="fr-card">
          <div className="fr-card-header">
            <div>
              <h3 className="fr-card-title">Test Transport &amp; Dispatch Safety</h3>
              <p className="fr-card-sub">
                Readiness: <strong>{settings?.sender_readiness || "not_configured"}</strong> · Mode:{" "}
                <strong>{settings?.mode || "DRY-RUN"}</strong>
              </p>
            </div>
          </div>

          <div className="fr-grid-3">
            <label className="fr-field">
              <span className="fr-label">Simulated Sender Address</span>
              <input
                className="fr-input"
                value={gmailUser}
                onChange={(e) => setGmailUser(e.target.value)}
                placeholder="student@founderreach.local"
              />
            </label>
            <label className="fr-field">
              <span className="fr-label">Dispatch Mode</span>
              <select
                className="fr-select"
                value={dryRun ? "dry_run" : "test_ready"}
                onChange={(e) => setDryRun(e.target.value === "dry_run")}
              >
                <option value="dry_run">Dry Run (Blocks all dispatches cleanly)</option>
                <option value="test_ready">Test-Send Ready (Delivers to Test Outbox)</option>
              </select>
            </label>
            <label className="fr-field">
              <span className="fr-label">Auto-Reply Mode</span>
              <select className="fr-select" value={autoReplyMode} onChange={(e) => setAutoReplyMode(e.target.value)}>
                <option value="propose">Propose Drafts (Human Review)</option>
                <option value="autonomous">Autonomous Safe Intents</option>
              </select>
            </label>
          </div>
        </section>

        <section className="fr-card">
          <h3 className="fr-card-title" style={{ marginBottom: 12 }}>Rate Caps, Sending Window &amp; Follow-Ups</h3>
          <div className="fr-grid-3">
            <label className="fr-field">
              <span className="fr-label">Daily Send Cap</span>
              <input className="fr-input" type="number" value={dailyCap} onChange={(e) => setDailyCap(Number(e.target.value))} />
            </label>
            <label className="fr-field">
              <span className="fr-label">Hourly Send Cap</span>
              <input className="fr-input" type="number" value={hourlyCap} onChange={(e) => setHourlyCap(Number(e.target.value))} />
            </label>
            <label className="fr-field">
              <span className="fr-label">Minimum Delay Between Sends (sec)</span>
              <input className="fr-input" type="number" value={sendDelayS} onChange={(e) => setSendDelayS(Number(e.target.value))} />
            </label>
            <label className="fr-field">
              <span className="fr-label">Window Start (HH:MM)</span>
              <input className="fr-input" value={windowStart} onChange={(e) => setWindowStart(e.target.value)} />
            </label>
            <label className="fr-field">
              <span className="fr-label">Window End (HH:MM)</span>
              <input className="fr-input" value={windowEnd} onChange={(e) => setWindowEnd(e.target.value)} />
            </label>
            <label className="fr-field">
              <span className="fr-label">Timezone</span>
              <input className="fr-input" value={timezoneName} onChange={(e) => setTimezoneName(e.target.value)} />
            </label>
            <label className="fr-field">
              <span className="fr-label">Follow-up Interval (Days)</span>
              <input className="fr-input" type="number" value={followupDays} onChange={(e) => setFollowupDays(Number(e.target.value))} />
            </label>
            <label className="fr-field">
              <span className="fr-label">Max Follow-Ups per Founder</span>
              <input className="fr-input" type="number" value={maxFollowups} onChange={(e) => setMaxFollowups(Number(e.target.value))} />
            </label>
            <div className="fr-stack" style={{ justifyContent: "center" }}>
              <label className="fr-row" style={{ fontSize: 13 }}>
                <input type="checkbox" checked={warmUpMode} onChange={(e) => setWarmUpMode(e.target.checked)} />
                <span>Warm-up cap ramp ({settings?.warm_up_current_limit || dailyCap}/day)</span>
              </label>
              <label className="fr-row" style={{ fontSize: 13 }}>
                <input type="checkbox" checked={autoReplyEnabled} onChange={(e) => setAutoReplyEnabled(e.target.checked)} />
                <span>Enable Auto-Reply Drafter on Replies</span>
              </label>
            </div>
          </div>

          <label className="fr-field" style={{ marginTop: 12 }}>
            <span className="fr-label">Blocked Domains (comma or newline separated)</span>
            <input className="fr-input" value={blockedDomains} onChange={(e) => setBlockedDomains(e.target.value)} placeholder="competitor.example" />
          </label>
        </section>

        <section className="fr-card">
          <div className="fr-card-header">
            <div>
              <h3 className="fr-card-title">Optional AI Provider Keys (Fernet-Encrypted, Never Required)</h3>
              <p className="fr-card-sub">
                FounderReach AI runs completely on local deterministic matching and templates without keys. Add Groq/Gemini keys only if you want optional cloud rewriting.
              </p>
            </div>
            <div className="fr-row">
              <span className="fr-pill">Groq keys: {settings?.groq_keys_count || 0}</span>
              <span className="fr-pill">Gemini keys: {settings?.gemini_keys_count || 0}</span>
            </div>
          </div>

          <div className="fr-grid-2">
            <label className="fr-field">
              <span className="fr-label">Optional Groq API Keys (leave blank to keep local mode)</span>
              <textarea
                className="fr-textarea"
                placeholder="Paste keys only if you want optional cloud LLM generation..."
                value={groqKeysInput}
                onChange={(e) => setGroqKeysInput(e.target.value)}
              />
            </label>
            <label className="fr-field">
              <span className="fr-label">Optional Gemini API Keys (leave blank to keep local mode)</span>
              <textarea
                className="fr-textarea"
                placeholder="Paste keys only if you want optional cloud LLM generation..."
                value={geminiKeysInput}
                onChange={(e) => setGeminiKeysInput(e.target.value)}
              />
            </label>
          </div>

          <div className="fr-between" style={{ marginTop: 14 }}>
            <div style={{ fontSize: 12.5, color: "var(--fr-text-muted)" }}>
              Built upon Finimatic Email Ops (MIT License, Copyright &copy; 2026 Ross Dmello). Credentials remain strictly local &amp; gitignored.
            </div>
            <button type="submit" className="fr-btn fr-btn-primary" disabled={saving}>
              {saving ? "Saving..." : "Save Settings"}
            </button>
          </div>
        </section>
      </form>
    </div>
  );
}
