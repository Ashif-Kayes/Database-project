import React, { useEffect, useState } from "react";
import "./App.css";

export default function LoanRequestsView({ onClose, approverId, onLogout }) {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState("");
  const [approverLocal, setApproverLocal] = useState(approverId || "");
  const [showBackToLogin, setShowBackToLogin] = useState(false); // ✅ new state

  const fetchRequests = async () => {
    setLoading(true);
    try {
      const res = await fetch("/loan/requests");
      const data = await res.json();
      if (res.ok) setRequests(data.requests || data);
      else setMsg("Failed to load");
    } catch (err) {
      setMsg("Network error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, []);

  const approve = async (requestId) => {
    setMsg("");
    try {
      const employeeToUse = approverId || approverLocal;
      if (!employeeToUse) {
        setMsg("Missing approver ID");
        return;
      }

      const res = await fetch("/loan/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          request_id: requestId,
          approver_employee_id: employeeToUse,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        setMsg("Approved");
        setShowBackToLogin(true); // ✅ show login button
        fetchRequests(); // refresh list
      } else {
        setMsg(data.error || "Approval failed");
      }
    } catch (err) {
      setMsg("Network error");
    }
  };

  return (
    <div className="auth-modal" onClick={onClose}>
      <div
        className="auth-card"
        onClick={(e) => e.stopPropagation()}
        style={{ width: "700px", maxWidth: "95%" }}
      >
        <h2 className="auth-title">Pending Loan Requests</h2>

        {loading ? (
          <div>Loading...</div>
        ) : (
          <div style={{ maxHeight: "60vh", overflowY: "auto" }}>
            {requests.length === 0 && <div>No pending requests</div>}
            {requests.map((r) => (
              <div key={r.request_id} className="loan-request-row">
                <div>
                  <strong>{r.customer_name || r.customer_id}</strong>
                </div>
                <div>Type: {r.loan_type}</div>
                <div>Amount: {r.amount}</div>
                <div>
                  Requested: {new Date(r.request_date).toLocaleString()}
                </div>

                {!approverId && (
                  <div style={{ marginTop: 6 }}>
                    <label style={{ display: "block" }}>
                      Approver employee ID
                    </label>
                    <input
                      value={approverLocal}
                      onChange={(e) => setApproverLocal(e.target.value)}
                      placeholder="employee id"
                    />
                  </div>
                )}

                <div style={{ marginTop: 8 }}>
                  <button
                    className="primary-btn"
                    onClick={() => approve(r.request_id)}
                  >
                    Approve
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {msg && <div className="auth-error">{msg}</div>}

        {showBackToLogin && (
          <div style={{ marginTop: 12 }}>
            <button
              className="primary-btn"
              onClick={() => {
                if (onLogout) onLogout();
              }}
            >
              Go to Login
            </button>
          </div>
        )}

        <div style={{ marginTop: 12, textAlign: "right" }}>
          <button className="link-btn" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
