
import { useEffect, useRef, useState } from "react";
import { getApprovals, decideApproval } from "./api/approvals";
import { getAuditLogs } from "./api/audit";
import { getExecutions, startExecution } from "./api/executions";
import { getSession, login, logout } from "./api/auth";
import type {
  ApprovalRequest,
  ApprovalStatus,
} from "./types/approval";
import type { AuditLog } from "./types/audit";
import type { ExecutionRecord, ExecutionStatus } from "./types/execution";

type ApprovalView = "ALL" | ApprovalStatus;
type DashboardView = ApprovalView | "AUDIT_HISTORY";

function App() {
  const [authenticated, setAuthenticated] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const [approvalRequests, setApprovalRequests] = useState<ApprovalRequest[]>([]);
  const approvalFetchVersion = useRef(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [auditLoading, setAuditLoading] = useState(true);
  const [auditError, setAuditError] = useState("");
  const [executions, setExecutions] = useState<ExecutionRecord[]>([]);
  const [executionLoading, setExecutionLoading] = useState(true);
  const [executionError, setExecutionError] = useState("");
  const [executingId, setExecutingId] = useState<string | null>(null);
  const [executionFeedback, setExecutionFeedback] = useState<Record<string, string>>({});

  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<DashboardView>("ALL");
  const [searchTerm, setSearchTerm] = useState("");

  async function fetchApprovals(showLoading = true) {
    const fetchVersion = ++approvalFetchVersion.current;
    try {
      if (showLoading) {
        setLoading(true);
      }

      setError(null);

      const data = await getApprovals();
      if (!Array.isArray(data.requests)) {
        throw new Error("Invalid approval response: requests must be a list.");
      }
      if (fetchVersion === approvalFetchVersion.current) {
        setApprovalRequests(data.requests);
      }
    } catch (err) {
      if (fetchVersion === approvalFetchVersion.current) {
        setError(err instanceof Error ? err.message : "Something went wrong");
      }
    } finally {
      if (fetchVersion === approvalFetchVersion.current) setLoading(false);
    }
  }

  async function fetchAuditLogs() {
    try {
      setAuditLoading(true);
      setAuditError("");

      const data = await getAuditLogs();
      setAuditLogs(data.logs);
    } catch (err) {
      setAuditError(
        err instanceof Error ? err.message : "Failed to fetch audit history"
      );
    } finally {
      setAuditLoading(false);
    }
  }

  async function fetchExecutions() {
    try {
      setExecutionError("");
      const data = await getExecutions();
      setExecutions(data.executions);
    } catch (err) {
      setExecutionError(
        err instanceof Error ? err.message : "Failed to fetch execution history"
      );
    } finally {
      setExecutionLoading(false);
    }
  }

  async function handleExecute(request: ApprovalRequest) {
    if (request.status !== "APPROVED") return;

    const existing = executions.find((execution) => execution.requestId === request.id);
    if (existing) {
      setExecutionFeedback((current) => ({
        ...current,
        [request.id]: existing.status === "RUNNING"
          ? "Execution running"
          : "Already executed",
      }));
      return;
    }

    try {
      setExecutingId(request.id);
      setExecutionFeedback((current) => ({ ...current, [request.id]: "" }));
      const started = await startExecution(request.id);
      setExecutionFeedback((current) => ({
        ...current,
        [request.id]: started.status === "RUNNING"
          ? "Execution started"
          : started.status === "SUCCEEDED"
            ? "Execution successful"
            : "Execution failed",
      }));
      await fetchExecutions();
    } catch (err) {
      setExecutionFeedback((current) => ({
        ...current,
        [request.id]: err instanceof Error ? err.message : "Execution failed",
      }));
    } finally {
      setExecutingId(null);
    }
  }

  async function handleDecision(
    id: string,
    decision: "APPROVED" | "REJECTED"
  ) {
    const reason = reasons[id]?.trim() ?? "";

    if (reason.length < 5) {
      setActionError("Reason must contain at least 5 characters.");
      return;
    }

    try {
      setSubmittingId(id);
      setActionError(null);
      setActionMessage(null);

      const updatedApproval = await decideApproval(
        id,
        decision,
        reason
      );

      // Invalidate approval list reads that began before this decision.
      approvalFetchVersion.current += 1;
      setApprovalRequests((current) =>
        current.map((request) =>
          request.id === id ? updatedApproval : request
        )
      );
      setActionMessage(`Request ${decision.toLowerCase()} successfully.`);
      void fetchAuditLogs();

      setReasons((current) => ({
        ...current,
        [id]: "",
      }));
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Decision failed"
      );
    } finally {
      setSubmittingId(null);
    }
  }

  // Automatically refresh requests every 5 seconds.
  useEffect(() => {
    let intervalId: number | undefined;
    void getSession().then((session) => {
      if (session) {
        setAuthenticated(true);
        fetchApprovals(); fetchAuditLogs(); fetchExecutions();
        intervalId = window.setInterval(() => { fetchApprovals(false); fetchAuditLogs(); fetchExecutions(); }, 5000);
      }
    }).catch((err) => setLoginError(err instanceof Error ? err.message : "Unable to check session"))
      .finally(() => setAuthReady(true));
    return () => { if (intervalId !== undefined) window.clearInterval(intervalId); };
  }, []);

  async function handleLogin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setLoginBusy(true); setLoginError("");
    try {
      await login(username, password); setAuthenticated(true); setPassword("");
      fetchApprovals(); fetchAuditLogs(); fetchExecutions();
    } catch (err) { setLoginError(err instanceof Error ? err.message : "Login failed"); }
    finally { setLoginBusy(false); setAuthReady(true); }
  }

  async function handleLogout() {
    try {
      await logout();
      setAuthenticated(false);
      setAuthReady(true);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Logout failed");
    }
  }

  const executionsByRequest = new Map(
    executions.map((execution) => [execution.requestId, execution])
  );

  function executionColor(status: ExecutionStatus) {
    if (status === "SUCCEEDED") return "#15803d";
    if (status === "FAILED") return "#dc2626";
    return "#2563eb";
  }

  function serviceNameFor(requestId: string) {
    const request = approvalRequests.find((item) => item.id === requestId);
    if (!request) return "Unavailable";
    try {
      const details = JSON.parse(request.details) as { serviceName?: unknown };
      return typeof details.serviceName === "string" ? details.serviceName : "Unavailable";
    } catch {
      return "Unavailable";
    }
  }

  function executionResult(result: string | null) {
    if (!result) return "No result recorded";
    try {
      return JSON.stringify(JSON.parse(result), null, 2);
    } catch {
      return result;
    }
  }

  const sortedAuditLogs = [...auditLogs].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  function auditDetails(details: string) {
    try {
      return JSON.stringify(JSON.parse(details), null, 2);
    } catch {
      return details;
    }
  }

  function auditEventLabel(eventType: AuditLog["eventType"]) {
    switch (eventType) {
      case "REQUEST_CREATED": return "Request Created";
      case "REQUEST_APPROVED": return "Request Approved";
      case "REQUEST_REJECTED": return "Request Rejected";
      case "EXECUTION_REQUESTED": return "Execution Requested";
      case "EXECUTION_STARTED": return "Execution Started";
      case "EXECUTION_SUCCEEDED": return "Execution Succeeded";
      case "EXECUTION_FAILED": return "Execution Failed";
      case "EXECUTION_DUPLICATE_BLOCKED": return "Duplicate Execution Blocked";
      case "EXECUTION_REJECTED_UNAPPROVED": return "Unapproved Execution Rejected";
    }
  }

  function auditEventColor(eventType: AuditLog["eventType"]) {
    if (eventType === "REQUEST_APPROVED" || eventType === "EXECUTION_SUCCEEDED") return "#15803d";
    if ([
      "REQUEST_REJECTED",
      "EXECUTION_FAILED",
      "EXECUTION_DUPLICATE_BLOCKED",
      "EXECUTION_REJECTED_UNAPPROVED",
    ].includes(eventType)) return "#dc2626";
    return "#2563eb";
  }

  const counts = {
    ALL: approvalRequests.length,
    PENDING: approvalRequests.filter((r) => r.status.toUpperCase() === "PENDING").length,
    APPROVED: approvalRequests.filter((r) => r.status.toUpperCase() === "APPROVED").length,
    REJECTED: approvalRequests.filter((r) => r.status.toUpperCase() === "REJECTED").length,
  };

  // This is the only source used to render approval cards. Audit events are independent.
  const normalizedSearch = searchTerm.trim().toLowerCase();
  const filteredRequests = approvalRequests.filter((request) => {
    const normalizedStatus = request.status.toUpperCase();
    const matchesStatus = activeView === "ALL" || activeView === "AUDIT_HISTORY" || normalizedStatus === activeView;
    const matchesSearch = [request.id, request.action, request.details]
      .some((value) => value.toLowerCase().includes(normalizedSearch));
    return matchesStatus && matchesSearch;
  });

  if (!authReady || (authenticated && loading)) {
    return <div style={styles.center}>Loading SecureOps...</div>;
  }

  if (!authenticated) return <main style={styles.center}>
    <h1>SecureOps reviewer sign in</h1>
    <form onSubmit={handleLogin} style={{ display: "grid", gap: 12, width: 280, margin: "20px auto" }}>
      <label>Reviewer ID<input autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} required /></label>
      <label>Password<input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
      {loginError && <p role="alert">{loginError}</p>}
      <button disabled={loginBusy}>{loginBusy ? "Signing in..." : "Sign in"}</button>
    </form>
  </main>;

  if (error) {
    return (
      <div style={styles.center}>
        <h2>Unable to load approvals</h2>
        <p>{error}</p>
        <button onClick={() => fetchApprovals()}>Retry</button>
      </div>
    );
  }

  return (
    <div className="dashboard-page" style={styles.page}>
      <header className="dashboard-header" style={styles.header}>
        <div>
          <h1 style={styles.heading}>SecureOps</h1>
          <p style={styles.subtitle}>
            Human-in-the-Loop AI Execution Platform
          </p>
        </div>

        <button
          style={styles.refreshButton}
          onClick={() => { fetchApprovals(); fetchAuditLogs(); fetchExecutions(); }}
        >
          Refresh
        </button>
        <button style={styles.refreshButton} onClick={() => { void handleLogout(); }}>Sign out</button>
      </header>

      {/* Summary cards */}
      <section className="dashboard-summary" style={styles.summaryGrid} aria-label="Approval status summary">
        {(["ALL", "PENDING", "APPROVED", "REJECTED"] as ApprovalView[]).map(
          (status) => (
            <div
              key={status}
              className={`summary-card summary-card--${status.toLowerCase()}`}
            >
              <span className="summary-card__label">{status === "ALL" ? "TOTAL" : status}</span>
              <span className="summary-card__value">{counts[status]}</span>
            </div>
          )
        )}
      </section>

      <nav className="dashboard-view-nav" role="tablist" aria-label="Dashboard views">
        {(["ALL", "PENDING", "APPROVED", "REJECTED"] as ApprovalView[]).map((view) => (
          <button
            key={view}
            id={`tab-${view.toLowerCase()}`}
            type="button"
            role="tab"
            aria-selected={activeView === view}
            aria-controls="approval-panel"
            className={`filter-button filter-button--${view.toLowerCase()}${activeView === view ? " is-active" : ""}`}
            onClick={() => setActiveView(view)}
          >
            <span>{view}</span>
            <span className="filter-button__count">{counts[view]}</span>
          </button>
        ))}
        <button
          id="tab-audit-history"
          type="button"
          role="tab"
          aria-selected={activeView === "AUDIT_HISTORY"}
          aria-controls="audit-panel"
          className={`filter-button filter-button--audit${activeView === "AUDIT_HISTORY" ? " is-active" : ""}`}
          onClick={() => setActiveView("AUDIT_HISTORY")}
        >
          <svg aria-hidden="true" viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M10 3a7 7 0 1 1-6.2 3.8M3 3v4h4" />
            <path d="M10 6v4l2.5 1.5" />
          </svg>
          <span>AUDIT HISTORY</span>
          <span className="filter-button__count">{auditLogs.length}</span>
        </button>
      </nav>

      {activeView !== "AUDIT_HISTORY" && <section id="approval-panel" role="tabpanel" aria-labelledby={`tab-${activeView.toLowerCase()}`} className="dashboard-section approval-section" style={styles.content}>
        <div style={styles.sectionHeader}>
          <div>
            <h2>Approval Requests</h2>
            <p style={styles.subtitle}>Review and control AI-requested operations.</p>
          </div>
          <span>{filteredRequests.length} of {approvalRequests.length} requests</span>
        </div>

        <div className="approval-search">
          <input
            type="search"
            placeholder="Search service, action, or request ID..."
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            style={styles.searchInput}
          />
        </div>

        {actionError && <p style={styles.error} role="alert">{actionError}</p>}
        {actionMessage && <p className="action-success" role="status">{actionMessage}</p>}

        {filteredRequests.length === 0 ? (
          <p style={styles.empty}>
            {normalizedSearch
              ? "No approval requests match your search and filter."
              : activeView === "ALL"
                ? "No approval requests found."
                : `No ${activeView.toLowerCase()} requests found.`}
          </p>
        ) : filteredRequests.map((request) => {
          const requestDetails = (() => {
            try {
              return JSON.parse(request.details) as Record<string, unknown>;
            } catch {
              return {};
            }
          })();
          const displayedStatus = request.status.toUpperCase() as ApprovalStatus;
          return (
            <article key={request.id} className="approval-card" style={styles.card}>
              <div style={styles.cardHeader}>
                <h3>{request.action.replaceAll("_", " ")}</h3>
                <span className={`request-status request-status--${displayedStatus.toLowerCase()}`} style={styles.status}>
                  {displayedStatus}
                </span>
              </div>

              <div className="request-facts">
                <div className="request-fact request-fact--id"><span>Request ID</span><code>{request.id}</code></div>
                <div className="request-fact"><span>Service</span><strong>{typeof requestDetails.serviceName === "string" ? requestDetails.serviceName : "Unavailable"}</strong></div>
                <div className="request-fact"><span>Version</span><strong>{typeof requestDetails.version === "string" ? requestDetails.version : "Unavailable"}</strong></div>
                <div className="request-fact"><span>Environment</span><strong>{typeof requestDetails.environment === "string" ? requestDetails.environment : "Unavailable"}</strong></div>
              </div>

              <div className="request-meta">
                <span><strong>Requested by</strong> {request.requestedBy}</span>
                <span><strong>Created</strong> {new Date(request.createdAt).toLocaleString()}</span>
              </div>

              {displayedStatus === "PENDING" ? (
                <div style={styles.reviewSection}>
                  <label style={styles.label} htmlFor={`reason-${request.id}`}>Reviewer decision</label>
                  <textarea
                    id={`reason-${request.id}`}
                    style={styles.textarea}
                    placeholder="Enter your review reason..."
                    value={reasons[request.id] ?? ""}
                    onChange={(event) => setReasons((current) => ({ ...current, [request.id]: event.target.value }))}
                  />
                  <div className="decision-actions">
                    <button
                      className="decision-button decision-button--approve"
                      disabled={(reasons[request.id] ?? "").trim().length < 5 || submittingId !== null}
                      onClick={() => handleDecision(request.id, "APPROVED")}
                    >
                      {submittingId === request.id ? <><span className="button-spinner" aria-hidden="true" /> Processing...</> : <><span aria-hidden="true">✓</span> Approve</>}
                    </button>
                    <button
                      className="decision-button decision-button--reject"
                      disabled={(reasons[request.id] ?? "").trim().length < 5 || submittingId !== null}
                      onClick={() => handleDecision(request.id, "REJECTED")}
                    >
                      {submittingId === request.id ? <><span className="button-spinner" aria-hidden="true" /> Processing...</> : <><span aria-hidden="true">×</span> Reject</>}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="decision-details">
                  <span><strong>{displayedStatus === "APPROVED" ? "Approved by" : "Rejected by"}</strong> {request.decidedBy ?? "Unavailable"}</span>
                  <span><strong>Reason</strong> {request.decisionReason ?? "No reason recorded"}</span>
                  <span><strong>Decision time</strong> {request.decidedAt ? new Date(request.decidedAt).toLocaleString() : "Unavailable"}</span>
                </div>
              )}

              {displayedStatus === "APPROVED" && (() => {
                const execution = executionsByRequest.get(request.id);
                const alreadyStarted = execution !== undefined;
                const executionFeedbackText = execution
                  ? execution.status === "RUNNING" ? "Execution running" : execution.status === "SUCCEEDED" ? "Execution successful" : "Execution failed"
                  : executionFeedback[request.id];
                return (
                  <div style={styles.executionAction}>
                    <button style={styles.executeButton} disabled={alreadyStarted || executingId === request.id} onClick={() => handleExecute(request)}>
                      {executingId === request.id ? "Starting..." : execution?.status === "RUNNING" ? "Execution running" : alreadyStarted ? "Already executed" : "Execute"}
                    </button>
                    {executionFeedbackText && <span>{executionFeedbackText}</span>}
                  </div>
                );
              })()}
            </article>
          );
        })}
      </section>}

      {activeView === "AUDIT_HISTORY" && <section id="audit-panel" role="tabpanel" aria-labelledby="tab-audit-history" className="dashboard-section audit-section" style={styles.content}>
        <div style={styles.sectionHeader}>
          <div>
            <h2>Audit History</h2>
            <p style={styles.subtitle}>A timeline of request creation and decisions.</p>
          </div>
          <span>{auditLogs.length} events</span>
        </div>

        {auditLoading && auditLogs.length === 0 ? (
          <p style={styles.empty}>Loading audit history...</p>
        ) : auditError ? (
          <div style={styles.error}>
            <span>{auditError}</span>{" "}
            <button onClick={() => fetchAuditLogs()}>Retry</button>
          </div>
        ) : sortedAuditLogs.length === 0 ? (
          <p style={styles.empty}>No audit events yet.</p>
        ) : sortedAuditLogs.map((log) => {
          const color = auditEventColor(log.eventType);
          const details = auditDetails(log.details);
          return (
            <article key={log.id} style={{ ...styles.card, borderLeft: `4px solid ${color}` }}>
              <div style={styles.cardHeader}>
                <h3>{auditEventLabel(log.eventType)}</h3>
                <span style={{ ...styles.status, color, backgroundColor: `${color}15` }}>
                  {log.eventType.replace("REQUEST_", "")}
                </span>
              </div>
              <div style={styles.metadata}>
                <span><strong>Actor:</strong> {log.actor}</span>
                <span><strong>Approval ID:</strong> <code>{log.approvalId}</code></span>
                <span><strong>Time:</strong> {new Date(log.createdAt).toLocaleString()}</span>
              </div>
              <pre style={styles.auditSummary}>{details}</pre>
              <details style={styles.auditDisclosure}>
                <summary>View full event details</summary>
                <pre style={styles.details}>{details}</pre>
              </details>
            </article>
          );
        })}
      </section>}

      {activeView !== "AUDIT_HISTORY" && <section className="dashboard-section execution-section" style={styles.content}>
        <div style={styles.sectionHeader}>
          <div>
            <h2>Execution Status</h2>
            <p style={styles.subtitle}>Execution history refreshes every five seconds.</p>
          </div>
          <span>{executions.length} executions</span>
        </div>

        {executionLoading ? (
          <p style={styles.empty}>Loading execution history...</p>
        ) : executionError ? (
          <div style={styles.error}>
            <span>{executionError}</span>{" "}
            <button onClick={() => fetchExecutions()}>Retry</button>
          </div>
        ) : executions.length === 0 ? (
          <p style={styles.empty}>No executions yet. Approved requests can be executed above.</p>
        ) : [...executions]
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
          .map((execution) => {
            const color = executionColor(execution.status);
            const request = approvalRequests.find((item) => item.id === execution.requestId);
            const details = executionResult(execution.result);
            return (
              <article key={execution.id} style={{ ...styles.card, borderLeft: `4px solid ${color}` }}>
                <div style={styles.cardHeader}>
                  <h3>{execution.operationType.replaceAll("_", " ")}</h3>
                  <span style={{ ...styles.status, color, backgroundColor: `${color}15` }}>
                    {execution.status}
                  </span>
                </div>
                <div style={styles.metadata}>
                  <span><strong>Request ID:</strong> <code>{execution.requestId}</code></span>
                  <span><strong>Execution ID:</strong> <code>{execution.id}</code></span>
                  <span><strong>Operation:</strong> {execution.operationType}</span>
                  <span><strong>Service:</strong> {serviceNameFor(execution.requestId)}</span>
                  <span><strong>Started:</strong> {new Date(execution.startedAt).toLocaleString()}</span>
                  <span><strong>Completed:</strong> {execution.completedAt
                    ? new Date(execution.completedAt).toLocaleString()
                    : "In progress"}</span>
                </div>
                {execution.failureReason && (
                  <p style={styles.failureReason}><strong>Failure reason:</strong> {execution.failureReason}</p>
                )}
                <details style={styles.auditDisclosure}>
                  <summary>View execution details</summary>
                  <p><strong>Service:</strong> {request ? serviceNameFor(request.id) : "Unavailable"}</p>
                  <pre style={styles.details}>{details}</pre>
                  {execution.failureReason && <pre style={styles.details}>{execution.failureReason}</pre>}
                </details>
              </article>
            );
          })}
      </section>}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: "100vh",
    background: "#f8fafc",
    padding: "32px",
    fontFamily: "Arial, sans-serif",
    color: "#111827",
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: "32px",
    flexWrap: "wrap",
    gap: "16px",
  },
  heading: {
    margin: 0,
    fontSize: "30px",
  },
  subtitle: {
    color: "#64748b",
    marginTop: "6px",
  },
  refreshButton: {
    padding: "10px 18px",
    border: "none",
    borderRadius: "7px",
    background: "#1d4ed8",
    color: "white",
    cursor: "pointer",
  },
  summaryGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
    gap: "16px",
    marginBottom: "36px",
  },
  content: {
    maxWidth: "1000px",
    margin: "0 auto",
  },
  searchInput: {
    width: "100%",
    padding: "12px",
    marginBottom: "20px",
    border: "1px solid #cbd5e1",
    borderRadius: "7px",
    boxSizing: "border-box",
    fontSize: "14px",
  },
  requestId: {
    fontSize: "11px",
    color: "#64748b",
    wordBreak: "break-all",
  },
  sectionHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "12px",
    marginBottom: "20px",
  },
  card: {
    background: "white",
    border: "1px solid #e5e7eb",
    borderRadius: "10px",
    padding: "22px",
    marginBottom: "16px",
  },
  cardHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "12px",
  },
  status: {
    padding: "6px 12px",
    borderRadius: "20px",
    fontSize: "12px",
    fontWeight: "bold",
  },
  details: {
    background: "#f1f5f9",
    padding: "14px",
    borderRadius: "7px",
    overflowX: "auto",
    fontSize: "13px",
  },
  auditSummary: {
    background: "#f8fafc",
    padding: "12px",
    borderRadius: "7px",
    overflow: "hidden",
    maxHeight: "72px",
    fontSize: "12px",
    color: "#475569",
  },
  auditDisclosure: {
    color: "#334155",
    fontSize: "13px",
    cursor: "pointer",
  },
  metadata: {
    display: "flex",
    flexWrap: "wrap",
    gap: "20px",
    color: "#64748b",
    fontSize: "12px",
    marginTop: "12px",
  },
  reviewSection: {
    borderTop: "1px solid #e5e7eb",
    marginTop: "18px",
    paddingTop: "18px",
  },
  label: {
    display: "block",
    fontWeight: "bold",
    marginBottom: "8px",
  },
  textarea: {
    width: "100%",
    minHeight: "75px",
    padding: "12px",
    border: "1px solid #cbd5e1",
    borderRadius: "7px",
    boxSizing: "border-box",
    fontFamily: "inherit",
  },
  actions: {
    display: "flex",
    gap: "10px",
    marginTop: "12px",
  },
  executionAction: {
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "12px",
    marginTop: "16px",
  },
  executeButton: {
    background: "#1d4ed8",
    color: "white",
    border: "none",
    borderRadius: "6px",
    padding: "10px 18px",
    cursor: "pointer",
  },
  failureReason: {
    color: "#b91c1c",
    background: "#fef2f2",
    padding: "10px 12px",
    borderRadius: "7px",
    fontSize: "13px",
  },
  approveButton: {
    background: "#15803d",
    color: "white",
    border: "none",
    borderRadius: "6px",
    padding: "10px 18px",
    cursor: "pointer",
  },
  rejectButton: {
    background: "#dc2626",
    color: "white",
    border: "none",
    borderRadius: "6px",
    padding: "10px 18px",
    cursor: "pointer",
  },
  reviewInfo: {
    background: "#f1f5f9",
    padding: "14px",
    borderRadius: "7px",
    marginTop: "16px",
    lineHeight: "1.8",
    fontSize: "13px",
  },
  error: {
    color: "#dc2626",
    background: "#fee2e2",
    padding: "12px",
    borderRadius: "7px",
  },
  empty: {
    textAlign: "center",
    padding: "40px",
    color: "#64748b",
  },
  center: {
    padding: "60px",
    textAlign: "center",
  },
};

export default App;
