import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import {
  approveAutoReplyProposal,
  approveFollowup,
  archiveReply,
  clearOutbox,
  createReply,
  deleteReply,
  fetchConversation,
  fetchImapReplies,
  generateConversationReply,
  processFollowups,
  processQueue,
  rejectAutoReplyProposal,
  restoreReply,
  sendConversationReply,
  simulateReply,
} from "../../api/client";
import type {
  ContactItem,
  FollowUpItem,
  QueueItem,
  ReplyItem,
  TestOutboxEmail,
} from "../../api/types";

interface OutreachTrackerPanelProps {
  contacts: ContactItem[];
  outbox: TestOutboxEmail[];
  queue: QueueItem[];
  followups: FollowUpItem[];
  replies: ReplyItem[];
  conversations: Array<Record<string, unknown>>;
  autoReplyPending: Array<Record<string, unknown>>;
  initialSubTab?: "outbox" | "queue" | "followups" | "replies" | "conversations" | "auto_reply";
  onRefresh: () => Promise<void>;
  onNotify: (message: string, isError?: boolean) => void;
}

const PRESETS = [
  { id: "positive_interest", label: "Positive Interest (wants GitHub & call)" },
  { id: "question", label: "Technical Question (stack & availability)" },
  { id: "objection", label: "Objection (tight bandwidth concern)" },
  { id: "negative_no", label: "Polite No (not hiring right now)" },
  { id: "unsubscribe", label: "Unsubscribe (stop emailing)" },
];

export function OutreachTrackerPanel({
  contacts,
  outbox,
  queue,
  followups,
  replies,
  conversations,
  autoReplyPending,
  initialSubTab,
  onRefresh,
  onNotify,
}: OutreachTrackerPanelProps) {
  const [subTab, setSubTab] = useState<
    "outbox" | "queue" | "followups" | "replies" | "conversations" | "auto_reply"
  >(initialSubTab || "outbox");

  // Outbox reply simulator state
  const [simContactId, setSimContactId] = useState(contacts[0]?.id || "");
  const [simPreset, setSimPreset] = useState("positive_interest");
  const [simCustomBody, setSimCustomBody] = useState("");
  const [busy, setBusy] = useState(false);

  // Manual replies form state
  const [manualContactId, setManualContactId] = useState(contacts[0]?.id || "");
  const [manualClass, setManualClass] = useState("reply");
  const [manualSummary, setManualSummary] = useState("");

  // Conversations viewer state
  const [activeConvContactId, setActiveConvContactId] = useState<string>(
    String(conversations[0]?.contact_id || contacts[0]?.id || ""),
  );
  const [threadMessages, setThreadMessages] = useState<
    Array<{
      id: string;
      direction: string;
      subject: string | null;
      body: string;
      source: string;
      auto_sent: boolean;
      occurred_at: string;
    }>
  >([]);
  const [convProvider, setConvProvider] = useState<"auto" | "local" | "groq" | "gemini">("auto");
  const [convInstruction, setConvInstruction] = useState("");
  const [convSubject, setConvSubject] = useState("");
  const [convBody, setConvBody] = useState("");

  useEffect(() => {
    if (initialSubTab) {
      setSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  useEffect(() => {
    if (!simContactId && contacts[0]?.id) setSimContactId(contacts[0].id);
    if (!manualContactId && contacts[0]?.id) setManualContactId(contacts[0].id);
    if (!activeConvContactId && (conversations[0]?.contact_id || contacts[0]?.id)) {
      setActiveConvContactId(String(conversations[0]?.contact_id || contacts[0]?.id));
    }
  }, [contacts, conversations, simContactId, manualContactId, activeConvContactId]);

  useEffect(() => {
    if (subTab !== "conversations" || !activeConvContactId) return;
    fetchConversation(activeConvContactId)
      .then((res) => setThreadMessages(res.messages || []))
      .catch(() => setThreadMessages([]));
  }, [subTab, activeConvContactId, outbox.length, replies.length]);

  const handleSimulateReply = async (targetContactId?: string) => {
    const cid = targetContactId || simContactId;
    if (!cid) {
      onNotify("Select a founder contact first to simulate a reply.", true);
      return;
    }
    setBusy(true);
    try {
      const res = await simulateReply({
        contact_id: cid,
        preset: simPreset,
        body: simCustomBody.trim() || undefined,
      });
      await onRefresh();
      setActiveConvContactId(cid);
      setSimCustomBody("");
      onNotify(
        `Simulated "${res.intent || res.classified_as}" reply from ${res.contact_email || "founder"}. Follow-ups auto-stopped & conversation updated.`,
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to simulate reply", true);
    } finally {
      setBusy(false);
    }
  };

  const handleManualReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!manualContactId) return;
    setBusy(true);
    try {
      await createReply({
        contact_id: manualContactId,
        classified_as: manualClass,
        raw_summary: manualSummary,
      });
      setManualSummary("");
      await onRefresh();
      onNotify("Logged reply event and updated follow-up stops.");
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to record reply", true);
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateConvReply = async () => {
    if (!activeConvContactId) return;
    setBusy(true);
    try {
      const res = await generateConversationReply(activeConvContactId, {
        provider: convProvider,
        instruction: convInstruction.trim() || undefined,
      });
      setConvSubject(res.subject);
      setConvBody(res.body);
      onNotify(`Generated contextual reply (${res.provider}).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Reply generation failed", true);
    } finally {
      setBusy(false);
    }
  };

  const handleSendConvReply = async () => {
    if (!activeConvContactId || !convSubject.trim() || !convBody.trim()) return;
    setBusy(true);
    try {
      const res = await sendConversationReply(activeConvContactId, {
        subject: convSubject,
        body: convBody,
      });
      await onRefresh();
      const conv = await fetchConversation(activeConvContactId);
      setThreadMessages(conv.messages || []);
      if (res.status === "sent") {
        setConvBody("");
        onNotify("Reply delivered safely to Test Outbox.");
      } else {
        onNotify(`Reply send status: ${String(res.status || res.error_code || "skipped")}`, true);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Failed to test-send reply", true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fr-stack">
      <div className="fr-subtabs">
        <button type="button" className={`fr-subtab ${subTab === "outbox" ? "active" : ""}`} onClick={() => setSubTab("outbox")}>
          Test Outbox &amp; Simulator ({outbox.length})
        </button>
        <button type="button" className={`fr-subtab ${subTab === "queue" ? "active" : ""}`} onClick={() => setSubTab("queue")}>
          Send Queue ({queue.length})
        </button>
        <button type="button" className={`fr-subtab ${subTab === "followups" ? "active" : ""}`} onClick={() => setSubTab("followups")}>
          Follow-ups ({followups.length})
        </button>
        <button type="button" className={`fr-subtab ${subTab === "replies" ? "active" : ""}`} onClick={() => setSubTab("replies")}>
          Replies &amp; Stops ({replies.length})
        </button>
        <button type="button" className={`fr-subtab ${subTab === "conversations" ? "active" : ""}`} onClick={() => setSubTab("conversations")}>
          Conversations ({conversations.length})
        </button>
        <button type="button" className={`fr-subtab ${subTab === "auto_reply" ? "active" : ""}`} onClick={() => setSubTab("auto_reply")}>
          Auto-Reply Review ({autoReplyPending.length})
        </button>
      </div>

      {subTab === "outbox" && (
        <div className="fr-stack">
          <section className="fr-card">
            <div className="fr-card-header">
              <div>
                <h3 className="fr-card-title">Founder Reply Simulator (No Real Inbox Needed)</h3>
                <p className="fr-card-sub">
                  Simulate an incoming reply from any founder to test automatic follow-up stops, intent classification, and thread replies.
                </p>
              </div>
            </div>
            <div className="fr-grid-3">
              <select className="fr-select" value={simContactId} onChange={(e) => setSimContactId(e.target.value)}>
                <option value="">Select founder contact...</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.creator_name || c.email} ({c.business_name || ""})
                  </option>
                ))}
              </select>
              <select className="fr-select" value={simPreset} onChange={(e) => setSimPreset(e.target.value)}>
                {PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>{p.label}</option>
                ))}
              </select>
              <button
                type="button"
                className="fr-btn fr-btn-primary"
                onClick={() => handleSimulateReply()}
                disabled={busy || !simContactId}
              >
                Simulate Founder Reply
              </button>
            </div>
            <input
              className="fr-input"
              style={{ marginTop: 10 }}
              placeholder="Optional custom reply text (leave blank to use realistic preset message)"
              value={simCustomBody}
              onChange={(e) => setSimCustomBody(e.target.value)}
            />
          </section>

          <section className="fr-card">
            <div className="fr-card-header">
              <div>
                <h3 className="fr-card-title">Persisted Test Outbox</h3>
                <p className="fr-card-sub">
                  Every approved email, conversation reply, canary test, and assistant send lands here instead of the live internet.
                </p>
              </div>
              {outbox.length > 0 && (
                <button
                  type="button"
                  className="fr-btn fr-btn-danger fr-btn-sm"
                  onClick={async () => {
                    const res = await clearOutbox();
                    await onRefresh();
                    onNotify(`Cleared ${res.cleared} simulated emails from Test Outbox.`);
                  }}
                >
                  Clear Outbox
                </button>
              )}
            </div>
            {outbox.length === 0 ? (
              <div className="fr-empty">
                <h4>Test Outbox is empty</h4>
                <p>
                  Approve a cold email in Email Studio (with Test-Send Ready enabled) or trigger a Test Canary in Settings to see simulated emails appear here.
                </p>
              </div>
            ) : (
              <div className="fr-stack">
                {outbox.map((item) => (
                  <article
                    key={item.id}
                    style={{
                      padding: 14,
                      borderRadius: 10,
                      border: "1px solid var(--fr-border)",
                      background: "var(--fr-canvas)",
                    }}
                  >
                    <div className="fr-between" style={{ marginBottom: 6 }}>
                      <div>
                        <strong style={{ fontSize: 14 }}>{item.subject || "(No subject)"}</strong>
                        <div style={{ fontSize: 12.5, color: "var(--fr-text-muted)", marginTop: 2 }}>
                          From: {item.sender} → To: <strong>{item.recipient}</strong>
                        </div>
                      </div>
                      <div className="fr-row" style={{ gap: 6 }}>
                        <span className="fr-pill fr-pill-violet">{item.source}</span>
                        <span className="fr-pill fr-pill-green">{item.status}</span>
                        {item.contact_id && item.contact_id !== "canary" && (
                          <button
                            type="button"
                            className="fr-btn fr-btn-sm fr-btn-soft"
                            onClick={() => handleSimulateReply(item.contact_id || undefined)}
                          >
                            Simulate Reply
                          </button>
                        )}
                      </div>
                    </div>
                    <pre className="fr-email-pre">{item.body}</pre>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {subTab === "queue" && (
        <section className="fr-card">
          <div className="fr-card-header">
            <div>
              <h3 className="fr-card-title">Send Queue &amp; Policy Gates</h3>
              <p className="fr-card-sub">Shows delivery state and policy gate results for queued emails.</p>
            </div>
            <button
              type="button"
              className="fr-btn fr-btn-primary fr-btn-sm"
              onClick={async () => {
                const res = await processQueue();
                await onRefresh();
                onNotify(`Processed ${res.processed || 0} queued items (sent: ${res.sent || 0}, deferred: ${res.deferred || 0}).`);
              }}
            >
              Process Pending Queue Now
            </button>
          </div>
          {queue.length === 0 ? (
            <div className="fr-empty">
              <h4>Send Queue is empty</h4>
              <p>Approved drafts are queued and checked against safety policy gates before hitting the Test Outbox.</p>
            </div>
          ) : (
            <div className="fr-table-wrap">
              <table className="fr-table">
                <thead>
                  <tr>
                    <th>Founder</th>
                    <th>Draft Subject</th>
                    <th>Step</th>
                    <th>Status</th>
                    <th>Policy Reasons</th>
                  </tr>
                </thead>
                <tbody>
                  {queue.map((q) => (
                    <tr key={q.id}>
                      <td>
                        <strong>{q.contact_name || q.contact_email || q.contact_id}</strong>
                        <div className="fr-card-sub">{q.contact_email}</div>
                      </td>
                      <td>{q.draft_subject || q.draft_id}</td>
                      <td>#{q.sequence_num}</td>
                      <td><span className="fr-pill">{q.status}</span></td>
                      <td>
                        {(q.policy_block_reasons || []).length > 0 ? (
                          <div className="fr-row" style={{ gap: 4 }}>
                            {q.policy_block_reasons.map((r) => (
                              <span key={r} className="fr-pill fr-pill-amber">{r}</span>
                            ))}
                          </div>
                        ) : (
                          <span className="fr-pill fr-pill-green">Passed</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {subTab === "followups" && (
        <section className="fr-card">
          <div className="fr-card-header">
            <div>
              <h3 className="fr-card-title">Follow-Up Sequences</h3>
              <p className="fr-card-sub">Follow-up drafts require approval before dispatching and automatically stop on reply.</p>
            </div>
            <button
              type="button"
              className="fr-btn fr-btn-soft fr-btn-sm"
              onClick={async () => {
                const res = await processFollowups();
                await onRefresh();
                onNotify(`Checked ${res.processed || 0} due follow-ups (${res.skipped || 0} drafted for approval, ${res.stopped || 0} stopped).`);
              }}
            >
              Run Due Follow-Ups Check
            </button>
          </div>
          {followups.length === 0 ? (
            <div className="fr-empty">
              <h4>No follow-ups scheduled yet</h4>
              <p>Sending a test cold email automatically schedules follow-up reminders according to your interval setting.</p>
            </div>
          ) : (
            <div className="fr-stack">
              {followups.map((f) => (
                <div key={f.id} className="fr-card" style={{ marginTop: 0, background: "var(--fr-canvas)" }}>
                  <div className="fr-between">
                    <div>
                      <strong>{f.contact_name || f.contact_email || f.contact_id}</strong>
                      <div className="fr-card-sub">Follow-up #{f.sequence_num} · {f.stop_reason ? `Stopped: ${f.stop_reason}` : `Status: ${f.status}`}</div>
                    </div>
                    <div className="fr-row">
                      <span className={`fr-pill ${f.status === "stopped" ? "fr-pill-rose" : "fr-pill-violet"}`}>{f.status}</span>
                      {f.pending_draft && !f.pending_draft.approved && (
                        <button
                          type="button"
                          className="fr-btn fr-btn-primary fr-btn-sm"
                          onClick={async () => {
                            try {
                              await approveFollowup(f.id);
                              await onRefresh();
                              onNotify("Approved & test-sent follow-up.");
                            } catch (err) {
                              onNotify(err instanceof Error ? err.message : "Follow-up approval failed", true);
                            }
                          }}
                        >
                          Approve &amp; Test-Send
                        </button>
                      )}
                    </div>
                  </div>
                  {f.pending_draft && (
                    <div style={{ marginTop: 8 }}>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>{f.pending_draft.subject}</div>
                      <pre className="fr-email-pre" style={{ marginTop: 4 }}>{f.pending_draft.body}</pre>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {subTab === "replies" && (
        <div className="fr-stack">
          <section className="fr-card">
            <div className="fr-card-header">
              <div>
                <h3 className="fr-card-title">Log Reply Manually or Fetch IMAP</h3>
                <p className="fr-card-sub">IMAP auto-polling was disabled cleanly in test mode; use Simulate Reply or manual log anytime.</p>
              </div>
              <button
                type="button"
                className="fr-btn fr-btn-sm"
                onClick={async () => {
                  const res = await fetchImapReplies();
                  await onRefresh();
                  onNotify(res.test_only ? "Test-send-only mode active; use Reply Simulator." : "IMAP check completed.");
                }}
              >
                Check IMAP Manually
              </button>
            </div>
            <form className="fr-grid-3" onSubmit={handleManualReply}>
              <select className="fr-select" value={manualContactId} onChange={(e) => setManualContactId(e.target.value)}>
                <option value="">Select founder...</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>{c.creator_name || c.email}</option>
                ))}
              </select>
              <select className="fr-select" value={manualClass} onChange={(e) => setManualClass(e.target.value)}>
                <option value="reply">Reply (Positive / Discussion)</option>
                <option value="unsubscribe">Unsubscribe (Opt-out)</option>
                <option value="bounce">Bounce</option>
                <option value="auto_reply">Auto Out-of-Office</option>
              </select>
              <div className="fr-row">
                <input
                  className="fr-input"
                  style={{ flex: 1 }}
                  placeholder="Summary note..."
                  value={manualSummary}
                  onChange={(e) => setManualSummary(e.target.value)}
                />
                <button type="submit" className="fr-btn fr-btn-primary" disabled={busy || !manualContactId}>Log</button>
              </div>
            </form>
          </section>

          <section className="fr-card">
            <h3 className="fr-card-title" style={{ marginBottom: 10 }}>Recorded Founder Replies</h3>
            {replies.length === 0 ? (
              <div className="fr-empty">
                <h4>No replies logged yet</h4>
                <p>Simulate a reply on the Test Outbox tab to see intent classification and follow-up stop automation in action.</p>
              </div>
            ) : (
              <div className="fr-stack">
                {replies.map((r) => (
                  <div key={r.id} className="fr-between" style={{ padding: 12, borderRadius: 8, border: "1px solid var(--fr-border)", background: "var(--fr-canvas)" }}>
                    <div style={{ flex: 1 }}>
                      <div className="fr-row" style={{ gap: 6 }}>
                        <strong>{r.contact_email || r.contact_id}</strong>
                        <span className="fr-pill fr-pill-violet">{r.classified_as}</span>
                        {r.intent && <span className="fr-pill fr-pill-green">{r.intent}</span>}
                        {r.archived_at && <span className="fr-pill">archived</span>}
                      </div>
                      <p className="fr-card-sub" style={{ marginTop: 4 }}>{r.raw_summary || "No summary"}</p>
                    </div>
                    <div className="fr-row" style={{ gap: 6 }}>
                      <button
                        type="button"
                        className="fr-btn fr-btn-sm"
                        onClick={async () => {
                          if (r.archived_at) {
                            await restoreReply(r.id);
                          } else {
                            await archiveReply(r.id);
                          }
                          await onRefresh();
                        }}
                      >
                        {r.archived_at ? "Restore" : "Archive"}
                      </button>
                      <button
                        type="button"
                        className="fr-btn fr-btn-sm fr-btn-danger"
                        onClick={async () => {
                          await deleteReply(r.id);
                          await onRefresh();
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {subTab === "conversations" && (
        <div className="fr-grid-2" style={{ gridTemplateColumns: "0.95fr 1.35fr", alignItems: "start" }}>
          <section className="fr-card" style={{ marginTop: 0 }}>
            <h3 className="fr-card-title" style={{ marginBottom: 10 }}>Founder Threads</h3>
            {contacts.length === 0 ? (
              <p className="fr-card-sub">No founder contacts yet.</p>
            ) : (
              <div className="fr-stack">
                {contacts.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`fr-btn ${activeConvContactId === c.id ? "fr-btn-soft" : ""}`}
                    style={{ justifyContent: "space-between", width: "100%" }}
                    onClick={() => setActiveConvContactId(c.id)}
                  >
                    <span>{c.creator_name || c.email}</span>
                    <span className="fr-pill">{c.status}</span>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="fr-card" style={{ marginTop: 0 }}>
            <div className="fr-between" style={{ marginBottom: 12 }}>
              <h3 className="fr-card-title">Thread History &amp; Reply Assistant</h3>
              {activeConvContactId && (
                <button
                  type="button"
                  className="fr-btn fr-btn-sm fr-btn-soft"
                  onClick={() => handleSimulateReply(activeConvContactId)}
                >
                  Simulate Founder Reply
                </button>
              )}
            </div>

            {threadMessages.length === 0 ? (
              <div className="fr-empty" style={{ marginBottom: 14 }}>
                <h4>No messages in this thread yet</h4>
                <p>Send a draft first or simulate a founder reply to test conversation continuations.</p>
              </div>
            ) : (
              <div className="fr-stack" style={{ marginBottom: 14 }}>
                {threadMessages.map((msg) => (
                  <div
                    key={msg.id}
                    style={{
                      padding: 10,
                      borderRadius: 8,
                      border: "1px solid var(--fr-border)",
                      background: msg.direction === "inbound" ? "#f5f3ff" : "var(--fr-canvas)",
                    }}
                  >
                    <div className="fr-between" style={{ fontSize: 12, marginBottom: 4 }}>
                      <strong>{msg.direction === "inbound" ? "Founder Replied" : "You Sent (Test Outbox)"}</strong>
                      <span className="fr-pill">{msg.source}</span>
                    </div>
                    {msg.subject && <div style={{ fontSize: 12.5, fontWeight: 600 }}>{msg.subject}</div>}
                    <pre className="fr-email-pre" style={{ marginTop: 4 }}>{msg.body}</pre>
                  </div>
                ))}
              </div>
            )}

            <div className="fr-stack">
              <div className="fr-grid-2">
                <select
                  className="fr-select"
                  value={convProvider}
                  onChange={(e) => setConvProvider(e.target.value as "auto" | "local" | "groq" | "gemini")}
                >
                  <option value="auto">Auto (Local Zero-Key / AI)</option>
                  <option value="local">Local Deterministic Reply</option>
                  <option value="groq">Groq LLM</option>
                  <option value="gemini">Gemini LLM</option>
                </select>
                <input
                  className="fr-input"
                  placeholder="Optional reply note (e.g. share GitHub link & Thu afternoon slots)"
                  value={convInstruction}
                  onChange={(e) => setConvInstruction(e.target.value)}
                />
              </div>
              <button
                type="button"
                className="fr-btn fr-btn-soft"
                onClick={handleGenerateConvReply}
                disabled={busy || threadMessages.length === 0}
              >
                Generate Grounded Reply
              </button>
              <input className="fr-input" placeholder="Reply Subject" value={convSubject} onChange={(e) => setConvSubject(e.target.value)} />
              <textarea className="fr-textarea" placeholder="Reply message..." value={convBody} onChange={(e) => setConvBody(e.target.value)} />
              <button
                type="button"
                className="fr-btn fr-btn-primary"
                onClick={handleSendConvReply}
                disabled={busy || !convSubject.trim() || !convBody.trim()}
              >
                Test-Send Reply to Outbox
              </button>
            </div>
          </section>
        </div>
      )}

      {subTab === "auto_reply" && (
        <section className="fr-card">
          <div className="fr-card-header">
            <div>
              <h3 className="fr-card-title">Proposed Auto-Replies Awaiting Approval</h3>
              <p className="fr-card-sub">When founders reply with questions or interest in propose mode, review drafts here.</p>
            </div>
          </div>
          {autoReplyPending.length === 0 ? (
            <div className="fr-empty">
              <h4>No pending auto-reply proposals</h4>
              <p>Enable Auto-Reply in Settings and simulate an incoming founder reply to queue a proposed response here.</p>
            </div>
          ) : (
            <div className="fr-stack">
              {autoReplyPending.map((item) => {
                const draftId = String(item.id || "");
                return (
                  <div key={draftId} className="fr-card" style={{ marginTop: 0, background: "var(--fr-canvas)" }}>
                    <div className="fr-between">
                      <div>
                        <strong>{String(item.contact_name || item.contact_email || "")}</strong>
                        <div className="fr-card-sub">Their reply: {String(item.their_reply || "")}</div>
                      </div>
                      <div className="fr-row">
                        <button
                          type="button"
                          className="fr-btn fr-btn-primary fr-btn-sm"
                          onClick={async () => {
                            await approveAutoReplyProposal(draftId);
                            await onRefresh();
                            onNotify("Auto-reply approved & delivered to Test Outbox.");
                          }}
                        >
                          Approve &amp; Test-Send
                        </button>
                        <button
                          type="button"
                          className="fr-btn fr-btn-danger fr-btn-sm"
                          onClick={async () => {
                            await rejectAutoReplyProposal(draftId);
                            await onRefresh();
                            onNotify("Rejected proposed auto-reply.");
                          }}
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 600, marginTop: 8 }}>{String(item.subject || "")}</div>
                    <pre className="fr-email-pre" style={{ marginTop: 4 }}>{String(item.body || "")}</pre>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
