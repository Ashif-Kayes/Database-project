import React, { useState } from 'react';
import './App.css';

export default function LoanModal({ customerId, onClose, onLogout }) {
  const [loanType, setLoanType] = useState('personal');
  const [amount, setAmount] = useState('');
  // allow user to enter customer id if their account lacks one
  const [customerIdLocal, setCustomerIdLocal] = useState(customerId || '');
  // purpose removed per request
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMsg('');
    const effectiveCustomerId = customerId || customerIdLocal;
    if (!effectiveCustomerId) {
      setMsg('missing-customer-id');
      setLoading(false);
      return;
    }
    const parsed = parseFloat(amount);
    if (isNaN(parsed) || parsed <= 0) {
      setMsg('invalid-amount');
      setLoading(false);
      return;
    }
    try {
      const res = await fetch('/loan/request', { method: 'POST', headers: { 'Content-Type':'application/json' }, body: JSON.stringify({ customer_id: effectiveCustomerId, loan_type: loanType, amount: parsed }) });
      const data = await res.json();
      if (res.ok) {
        setMsg('Loan request sent');
      } else {
        setMsg(data.error || 'request-failed');
      }
    } catch (err) {
      setMsg('network-error');
    } finally { setLoading(false); }
  };

  return (
    <div className="auth-modal" onClick={onClose}>
      <div className="auth-card" onClick={e => e.stopPropagation()}>
        <form className="auth-form" onSubmit={submit}>
          <h2 className="auth-title">Request a Loan</h2>
          <label>Loan type</label>
          <select value={loanType} onChange={e => setLoanType(e.target.value)}>
            <option value="personal">Personal</option>
            <option value="home">Home</option>
            <option value="auto">Auto</option>
            <option value="business">Business</option>
          </select>
          <label>Amount</label>
          <input type="number" step="0.01" min="0.01" required value={amount} onChange={e => setAmount(e.target.value)} placeholder="0.00" />
          {!customerId && (
            <>
              <label>Customer ID</label>
              <input value={customerIdLocal} onChange={e => setCustomerIdLocal(e.target.value)} required placeholder="existing customer id" />
            </>
          )}
          {/* purpose removed */}
          <div className="auth-actions">
            <button className="primary-btn" type="submit" disabled={loading}>{loading ? 'Sending...' : 'Send request'}</button>
            <button type="button" className="link-btn" onClick={onClose}>Cancel</button>
          </div>
          {msg && <div className="auth-error">{msg}</div>}
          {msg === 'Loan request sent' && (
            <div style={{ marginTop: 8 }}>
              <button className="primary-btn" onClick={() => { onClose && onClose(); if (onLogout) onLogout(); }}>Go to login</button>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
