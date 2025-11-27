import React, { useState, useEffect } from 'react';
import './App.css';

export default function TransactionModal({ customerId, onClose }) {
  const [amount, setAmount] = useState('');
  const [type, setType] = useState('deposit');
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(false);
  const [balance, setBalance] = useState(null);

  const fetchBalance = async () => {
    try {
      const res = await fetch(`/account/balance?customer_id=${customerId}&card_id=`);
      const data = await res.json();
      if (res.ok && data.balance !== undefined) setBalance(data.balance);
      else setBalance(null);
    } catch {
      setBalance(null);
    }
  };

  useEffect(() => { fetchBalance(); }, [customerId]);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMsg('');
    const parsed = parseFloat(amount);
    if (!customerId) { setMsg('Missing customer id'); setLoading(false); return; }
    if (isNaN(parsed) || parsed <= 0) { setMsg('Invalid amount'); setLoading(false); return; }
    try {
      const res = await fetch('/transaction/request', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customer_id: customerId, tx_type: type, amount: parsed })
      });
      const data = await res.json();
      if (res.ok) { setMsg('Request sent'); setAmount(''); }
      else setMsg(data.error || 'Request failed');
    } catch {
      setMsg('Network error');
    } finally { setLoading(false); }
  };

  return (
    <div className="auth-modal" onClick={onClose}>
      <div className="auth-card" onClick={e=>e.stopPropagation()}>
        <form className="auth-form" onSubmit={submit}>
          <h2 className="auth-title">New Transaction</h2>
          <div style={{fontWeight:600}}>Current Balance: {balance!==null?Number(balance).toFixed(2):'...'}</div>
          <label>Type</label>
          <select value={type} onChange={e=>setType(e.target.value)}>
            <option value="deposit">Deposit</option>
            <option value="withdraw">Withdraw</option>
          </select>
          <label>Amount</label>
          <input type="number" step="0.01" min="0.01" required value={amount} onChange={e=>setAmount(e.target.value)} />
          <div className="auth-actions">
            <button className="primary-btn" type="submit" disabled={loading}>{loading? 'Sending...' : 'Send Request'}</button>
            <button type="button" className="link-btn" onClick={onClose}>Cancel</button>
          </div>
          {msg && <div className="auth-error">{msg}</div>}
        </form>
      </div>
    </div>
  );
}
