import React, { useState } from 'react';
import './App.css';

export default function BalanceTransferModal({ customerId, onClose, onSuccess }) {
  const [toAccount, setToAccount] = useState('');
  const [amount, setAmount] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    setError('');
    const num = Number(amount);
    if (!toAccount || String(toAccount).trim() === '') return setError('Please enter the target account ID.');
    if (!num || num <= 0) return setError('Please enter a valid amount greater than 0.');
    setLoading(true);
    try {
      const payload = { from_customer_id: customerId, to_account_id: String(toAccount).trim(), amount: num };
      const res = await fetch('/transfer', { method: 'POST', headers: { 'Content-Type':'application/json' }, body: JSON.stringify(payload) });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || data.message || 'Transfer failed.');
      } else {
        onSuccess && onSuccess(data);
        onClose && onClose();
      }
    } catch (err) {
      setError('Server error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-modal" onClick={onClose}>
      <div className="auth-card" onClick={e => e.stopPropagation()}>
        <form className="auth-form" onSubmit={submit}>
          <h2 className="auth-title">Balance Transfer</h2>

          <label>To Account ID</label>
          <input
            type="text"
            value={toAccount}
            onChange={e => setToAccount(e.target.value)}
            placeholder="Enter target account id"
            autoFocus
            aria-label="Target account id"
          />

          <label>Amount</label>
          <input
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0"
            value={amount}
            onChange={e => setAmount(e.target.value)}
            placeholder="0.00"
            aria-label="Amount to transfer"
          />

          <div className="auth-actions">
            <button className="primary-btn" type="submit" disabled={loading}>{loading ? 'Processing...' : 'Send'}</button>
            <button type="button" className="link-btn" onClick={onClose}>Cancel</button>
          </div>

          {error && <div className="auth-error">{error}</div>}
        </form>
      </div>
    </div>
  );
}
