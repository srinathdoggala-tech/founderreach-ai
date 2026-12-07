import { useEffect, useState } from "react";
import { fetchMatchHistory, patchMatch } from "../../api/client";
import type { FounderMatchItem, TestOutboxEmail } from "../../api/types";

interface Props {
  matches: FounderMatchItem[];
  outbox: TestOutboxEmail[];
  onRefresh: () => Promise<void>;
  onNotify: (message: string, isError?: boolean) => void;
}

const STATUS_OPTIONS = [
  ["discovered", "Discovered"], ["matched", "Matched"], ["drafted", "Drafted"],
  ["reviewed", "Reviewed"], ["test_sent", "Test sent"], ["contacted", "Contacted (manual)"],
  ["replied", "Replied (manual)"], ["follow_up_required", "Follow-up required"], ["closed", "Closed"],
];

export function FounderOutreachTrackerPanel({ matches, outbox, onRefresh, onNotify }: Props) {
  const [selectedId, setSelectedId] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [query, setQuery] = useState("");
  const [statusNote, setStatusNote] = useState("");
  const [history, setHistory] = useState<Array<{ id: string; from_status: string; to_status: string; note: string; changed_by: string; created_at: string | null }>>([]);
  const [busyId, setBusyId] = useState("");
  const filteredMatches = matches.filter((match) => {
    if (statusFilter && match.status !== statusFilter) return false;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      const hay = `${match.founder?.full_name || ""} ${match.startup?.name || ""} ${match.status}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  const selected = matches.find((match) => match.id === selectedId) || filteredMatches[0] || null;

  useEffect(() => {
    if (!selected) { setHistory([]); return; }
    fetchMatchHistory(selected.id).then((result) => setHistory(result.items || [])).catch(() => setHistory([]));
  }, [selected?.id, selected?.updated_at]);

  const changeStatus = async (matchId: string, status: string) => {
    setBusyId(matchId);
    try {
      await patchMatch(matchId, status, statusNote);
      setStatusNote("");
      await onRefresh();
      const result = await fetchMatchHistory(matchId);
      setHistory(result.items || []);
      onNotify(`Outreach status changed to ${status.replace(/_/g, " ")}.`);
    } catch (error) {
      onNotify(error instanceof Error ? error.message : "Could not update outreach status", true);
    } finally { setBusyId(""); }
  };

  const pipelineCounts = STATUS_OPTIONS.map(([value, label]) => [label, matches.filter((match) => match.status === value).length] as const);
  const testOutbox = outbox.filter((item) => item.source === "founderreach_test");

  return (
    <div className="fr-stack">
      <section className="fr-card">
        <div className="fr-card-header">
          <div>
            <h3 className="fr-card-title">Outreach Pipeline</h3>
            <p className="fr-card-sub">Only test delivery is automatic. Contacted and Replied are manual updates recorded with an audit timeline.</p>
          </div>
          <span className="fr-pill">{filteredMatches.length} / {matches.length} shown</span>
        </div>
        <div className="fr-stats-grid" style={{ marginBottom: 14 }}>
          {pipelineCounts.map(([label, count]) => <div className="fr-stat-card" key={label}><div className="fr-stat-label">{label}</div><div className="fr-stat-value">{count}</div></div>)}
        </div>
        <div className="fr-grid-3">
          <input className="fr-input" placeholder="Search founder or startup..." value={query} onChange={(e) => setQuery(e.target.value)} />
          <select className="fr-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All 9 Pipeline Statuses</option>
            {STATUS_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <input
            className="fr-input"
            placeholder="Optional audit note for next status update..."
            value={statusNote}
            onChange={(e) => setStatusNote(e.target.value)}
          />
        </div>
      </section>

      <section className="fr-card fr-table-wrap">
        <table className="fr-table">
          <thead><tr><th>Founder / Startup</th><th>Match</th><th>Status</th><th>Update status</th></tr></thead>
          <tbody>
            {filteredMatches.map((match) => <tr key={match.id} onClick={() => setSelectedId(match.id)} style={{ cursor: "pointer", background: selected?.id === match.id ? "var(--fr-canvas)" : undefined }}>
              <td><strong>{match.founder?.full_name || "Founder not sourced"}</strong><br /><span className="fr-card-sub">{match.startup?.name || "Unknown startup"}</span></td>
              <td>{match.score}/100 · {match.tier}</td>
              <td><span className="fr-pill">{match.status.replace(/_/g, " ")}</span></td>
              <td><select className="fr-select" value={match.status} onChange={(event) => { event.stopPropagation(); void changeStatus(match.id, event.target.value); }} disabled={busyId === match.id} onClick={(event) => event.stopPropagation()}>
                {STATUS_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select></td>
            </tr>)}
          </tbody>
        </table>
        {filteredMatches.length === 0 && <div className="fr-empty"><h4>No outreach records match current filter</h4><p>Compute matches in Founder Matches or clear the status filter.</p></div>}
      </section>

      <div className="fr-grid-2">
        <section className="fr-card">
          <h3 className="fr-card-title">Status History</h3>
          {!selected || history.length === 0 ? <p className="fr-card-sub">Select a match with a status change to view its history.</p> : (
            <div className="fr-stack">{history.map((event) => <div key={event.id} style={{ borderLeft: "2px solid var(--fr-blue)", padding: "2px 0 8px 12px" }}>
              <strong>{event.from_status || "Created"} → {event.to_status}</strong>
              <div className="fr-card-sub">{event.note || "Status updated"} · {event.changed_by} · {event.created_at ? new Date(event.created_at).toLocaleString() : ""}</div>
            </div>)}</div>
          )}
        </section>
        <section className="fr-card">
          <h3 className="fr-card-title">Test Delivery Outbox</h3>
          <p className="fr-card-sub">Fake transport only; each message is addressed to the candidate's own profile email.</p>
          {testOutbox.length === 0 ? <p className="fr-card-sub">No test messages recorded yet.</p> : <div className="fr-stack">
            {testOutbox.slice(0, 8).map((item) => <div key={item.id} style={{ padding: 10, border: "1px solid var(--fr-border)", borderRadius: 8 }}>
              <strong>{item.subject}</strong><div className="fr-card-sub">To: {item.recipient} · {item.status} · {item.created_at ? new Date(item.created_at).toLocaleString() : ""}</div>
            </div>)}
          </div>}
        </section>
      </div>
    </div>
  );
}
