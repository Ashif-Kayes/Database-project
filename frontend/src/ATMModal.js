import React, { useState, useEffect } from 'react';
import './App.css';

export default function ATMModal({ customerId, cardId, onClose }) {
  const [amount, setAmount] = useState('');
  const [type, setType] = useState('deposit');
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [balance, setBalance] = useState(null);

  // Fetch current balance on mount and after transaction
  const fetchBalance = async () => {
    if (!customerId || !cardId) return;
    try {
      const res = await fetch(`/account/balance?customer_id=${customerId}&card_id=${cardId}`);
      const data = await res.json();
      if (res.ok && data.balance !== undefined) setBalance(data.balance);
      else setBalance(null);
    } catch {
      setBalance(null);
    }
  };

  useEffect(() => {
    fetchBalance();
    // eslint-disable-next-line
  }, [customerId]);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMsg('');
    const parsed = parseFloat(amount);
    if (!customerId || !cardId) {
      setMsg('Missing customer or card ID');
      setLoading(false);
      return;
    }
    if (isNaN(parsed) || parsed <= 0) {
      setMsg('Invalid amount');
      setLoading(false);
      return;
    }
    if (type === 'withdraw' && balance !== null && parsed > balance) {
      setMsg('Cannot withdraw more than current balance');
      setLoading(false);
      return;
    }
    try {
      const res = await fetch(`/${type}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customer_id: customerId, card_id: cardId, amount: parsed })
      });
      const data = await res.json();
      if (res.ok) {
        setMsg(type === 'deposit' ? 'Deposit successful' : 'Withdrawal successful');
        setAmount('');
        await fetchBalance();
      } else {
        if (data.error === 'amount-limit') {
          setMsg('Amount must be less than 20000');
        } else if (data.error === 'insufficient-funds') {
          setMsg('Cannot withdraw more than current balance');
        } else {
          setMsg(data.error || 'Transaction failed');
        }
      }
    } catch (err) {
      setMsg('Network error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-modal" onClick={onClose}>
      <div className="auth-card" onClick={e => e.stopPropagation()}>
        <form className="auth-form" onSubmit={submit}>
          <h2 className="auth-title">ATM Transaction</h2>
          <div style={{ marginBottom: 12, fontWeight: 600 }}>
            Current Balance: {balance !== null && !isNaN(Number(balance)) ? Number(balance).toFixed(2) : '...'}
          </div>
          <label>Type</label>
          <select value={type} onChange={e => setType(e.target.value)}>
            <option value="deposit">Deposit</option>
            <option value="withdraw">Withdraw</option>
          </select>
          <label>Amount</label>
          <input type="number" step="0.01" min="0.01" required value={amount} onChange={e => setAmount(e.target.value)} placeholder="0.00" />
          <div className="auth-actions">
            <button className="primary-btn" type="submit" disabled={loading}>{loading ? 'Processing...' : 'Submit'}</button>
            <button type="button" className="link-btn" onClick={onClose}>Cancel</button>
          </div>
          {msg && <div className="auth-error">{msg}</div>}
        </form>
      </div>
    </div>
  );
}
