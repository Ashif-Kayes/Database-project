import React, { useEffect, useState } from 'react';
import './App.css';

function LoginForm({ onLogin, switchToSignup }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('customer');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, role })
      });
      const data = await res.json();
      if (res.ok && data.status === 'ok') onLogin(data.user);
      else setError(data.error || 'Invalid credentials');
    } catch (err) {
      setError('Network error');
    } finally { setLoading(false); }
  }

  return (
    <form onSubmit={submit} className="auth-form">
      <h2 className="auth-title">Sign in</h2>
      <label>Role</label>
      <select value={role} onChange={e => setRole(e.target.value)}>
        <option value="customer">Customer</option>
        <option value="employee">Employee</option>
      </select>
      <label>Username</label>
      <input value={username} onChange={e => setUsername(e.target.value)} required />
      <label>Password</label>
      <input type="password" value={password} onChange={e => setPassword(e.target.value)} required />
      {error && <div className="auth-error">{error}</div>}
      <div className="auth-actions">
        <button type="submit" className="primary-btn" disabled={loading}>{loading ? 'Signing in...' : 'Login'}</button>
        <button type="button" className="link-btn" onClick={switchToSignup}>Don't you have an account? Register now</button>
      </div>
    </form>
  );
}

function SignupForm({ onSignedUp, switchToLogin }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('customer');
  const [customerId, setCustomerId] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    const body = { username, password, role };
    if (role === 'customer') body.customer_id = customerId;
    if (role === 'employee') body.employee_id = employeeId;
    try {
      const res = await fetch('/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      if (res.ok && data.status === 'ok') onSignedUp();
      else setError(data.error || 'Signup failed');
    } catch (err) {
      setError('Network error');
    } finally { setLoading(false); }
  }

  return (
    <form onSubmit={submit} className="auth-form">
      <h2 className="auth-title">Create account</h2>
      <label>Role</label>
      <select value={role} onChange={e => setRole(e.target.value)}>
        <option value="customer">Customer</option>
        <option value="employee">Employee</option>
      </select>
      <label>Username</label>
      <input value={username} onChange={e => setUsername(e.target.value)} required />
      <label>Password</label>
      <input type="password" value={password} onChange={e => setPassword(e.target.value)} required />
      {role === 'customer' && (
        <>
          <label>Customer ID (existing)</label>
          <input value={customerId} onChange={e => setCustomerId(e.target.value)} required />
        </>
      )}
      {role === 'employee' && (
        <>
          <label>Employee ID (existing)</label>
          <input value={employeeId} onChange={e => setEmployeeId(e.target.value)} required />
        </>
      )}
      {error && <div className="auth-error">{error}</div>}
      <div className="signup-actions">
        <button type="submit" className="primary-btn" disabled={loading}>{loading ? 'Creating...' : 'Sign up'}</button>
        <button type="button" className="link-btn" onClick={switchToLogin}>Back to login</button>
      </div>
    </form>
  );
}

export default function Auth({ onAuth }) {
  const [mode, setMode] = useState('login'); // login | signup | signup-success
  const [user, setUser] = useState(null);

  useEffect(() => {
    if (user && onAuth) onAuth(user);
  }, [user, onAuth]);

  const handleSignedUp = () => setMode('signup-success');

  return (
    <div className="auth-modal">
      <div className="auth-card">
        {mode === 'login' && (
          <LoginForm onLogin={u => setUser(u)} switchToSignup={() => setMode('signup')} />
        )}
        {mode === 'signup' && (
          <SignupForm onSignedUp={handleSignedUp} switchToLogin={() => setMode('login')} />
        )}
        {mode === 'signup-success' && (
          <div className="auth-form">
            <h2 className="auth-title">Sign up successful</h2>
            <p className="lead">Your account was created. Please go back to login.</p>
            <div className="signup-actions">
              <button className="primary-btn" onClick={() => setMode('login')}>Go to login</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
