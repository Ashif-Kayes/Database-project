import React, { useState } from 'react';
import './App.css';

export default function CardAuthModal({ customerId, onCardAuth, onSetPassword, onClose }) {
  const [cardId, setCardId] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMsg('');
    if (!cardId || !password) {
      setMsg('Card ID and password required');
      setLoading(false);
      return;
    }
    try {
      const res = await fetch('/card/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customer_id: customerId, card_id: cardId, password })
      });
      const data = await res.json();
      if (res.ok && data.status === 'ok') {
        onCardAuth(cardId);
      } else {
        setMsg(data.error || 'Invalid card or password');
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
          <h2 className="auth-title">ATM Card Login</h2>
          <label>Card ID</label>
          <input value={cardId} onChange={e => setCardId(e.target.value)} required placeholder="Enter your Card ID" />
          <label>Password</label>
          <input type="password" value={password} onChange={e => setPassword(e.target.value)} required placeholder="Card password" />
          <div className="auth-actions">
            <button className="primary-btn" type="submit" disabled={loading}>{loading ? 'Checking...' : 'Login'}</button>
            <button type="button" className="link-btn" onClick={onSetPassword}>Set password</button>
            <button type="button" className="link-btn" onClick={onClose}>Cancel</button>
          </div>
          {msg && <div className="auth-error">{msg}</div>}
        </form>
      </div>
    </div>
  );
}
