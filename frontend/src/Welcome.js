import React from 'react';

export default function Welcome({ onStart }) {
  return (
    <div className="Welcome">
      <header className="Welcome-header">
  <h1 className="welcome-title"><span className="reveal">Welcome to Bank Management System</span></h1>
        <p className="lead">Manage customers, accounts and transactions easily.</p>
        <div className="welcome-actions">
          <button className="primary-btn" onClick={onStart}>Get started</button>
        </div>
      </header>
    </div>
  );
}
