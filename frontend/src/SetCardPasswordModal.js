import React, { useState } from 'react';
import './App.css';

export default function SetCardPasswordModal({ customerId, onDone, onClose }) {
  const [cardId, setCardId] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMsg('');
    if (!cardId || !password || !confirm) {
      setMsg('All fields required');
      setLoading(false);
      return;
    }
    if (password !== confirm) {
      setMsg('Passwords do not match');
      setLoading(false);
      return;
    }
    try {
      const res = await fetch('/card/set-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customer_id: customerId, card_id: cardId, password })
      });
      const data = await res.json();
      if (res.ok && data.status === 'ok') {
        setMsg('Password set!');
        setTimeout(() => onDone(cardId), 1000);
      } else {
        setMsg(data.error || 'Failed to set password');
      }
    } catch {
      setMsg('Network error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-modal" onClick={onClose}>
      <div className="auth-card" onClick={e => e.stopPropagation()}>
        <form className="auth-form" onSubmit={submit}>
          <h2 className="auth-title">Set Card Password</h2>
          <label>Card ID</label>
          <input value={cardId} onChange={e => setCardId(e.target.value)} required placeholder="Enter your Card ID" />
          <label>Password</label>
          <input type="password" value={password} onChange={e => setPassword(e.target.value)} required placeholder="New password" />
          <label>Confirm Password</label>
          <input type="password" value={confirm} onChange={e => setConfirm(e.target.value)} required placeholder="Confirm password" />
          <div className="auth-actions">
            <button className="primary-btn" type="submit" disabled={loading}>{loading ? 'Setting...' : 'Set Password'}</button>
            <button type="button" className="link-btn" onClick={onClose}>Cancel</button>
          </div>
          {msg && <div className="auth-error">{msg}</div>}
        </form>
      </div>
    </div>
  );
}
