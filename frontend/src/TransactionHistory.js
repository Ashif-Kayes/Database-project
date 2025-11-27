import { useEffect, useState } from 'react';

export default function TransactionHistory({ customerId: initialCustomerId, onClose }) {
  const [loading, setLoading] = useState(true);
  const [transactions, setTransactions] = useState([]);
  const [customerId, setCustomerId] = useState(initialCustomerId || '');
  const [useCustomer, setUseCustomer] = useState(!!initialCustomerId);

  useEffect(() => {
    // On mount: if employee view (useCustomer=false) load all transactions.
    // If this component was opened for a specific customer and customerId present, load that customer's txs.
    if (!useCustomer || (useCustomer && customerId)) {
      fetchTx();
    } else {
      setLoading(false);
    }
  }, [customerId, useCustomer]);

  const fetchTx = async () => {
    setLoading(true);
    try {
      if (!useCustomer) {
        // Employee view: get all transactions across customers
        const res = await fetch('/transactions/all');
        const data = await res.json().catch(() => ({}));
  const txs = Array.isArray(data.transactions) ? data.transactions : [];
  setTransactions(txs);
      } else {
        // Per-customer: use unified server endpoint to avoid duplicate merging
        const res = await fetch(`/transactions/all?customer_id=${encodeURIComponent(customerId)}`);
        const data = await res.json().catch(() => ({}));
        const txs = Array.isArray(data.transactions) ? data.transactions : [];
        setTransactions(txs);
      }
    } catch (e) {
      setTransactions([]);
    } finally {
      setLoading(false);
    }
  };
  // No client-side filters. transactions is the source of truth and rendered directly.

  return (
    <div style={{ position: 'fixed', left:0, top:0, right:0, bottom:0, background: 'rgba(6,7,12,0.6)', display:'flex', alignItems:'center', justifyContent:'center', zIndex:2000 }}>
      <div style={{ width: '90%', maxWidth: 1000, maxHeight: '85vh', background: '#fff', borderRadius: 10, padding: 20, overflow: 'auto' }}>
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
          <h3 style={{ margin:0 }}>Transaction History</h3>
          <button onClick={() => onClose && onClose()} style={{ background:'#ff5252', color:'#fff', border:'none', padding:'8px 12px', borderRadius:8, cursor:'pointer' }}>Close</button>
        </div>

        <div style={{ display:'flex', gap:10, marginTop:12, alignItems:'center' }}>
          {!initialCustomerId && (
            <div style={{ display:'flex', gap:8, alignItems:'center' }}>
              <input placeholder="Customer ID" value={customerId} onChange={e => setCustomerId(e.target.value)} style={{ padding:6 }} />
        <button onClick={() => { if (!customerId) return; setUseCustomer(true); fetchTx(); }} style={{ padding:'8px 10px' }}>Load</button>
        <button onClick={() => { setCustomerId(''); setUseCustomer(false); fetchTx(); }} style={{ padding:'8px 10px' }}>Show All</button>
            </div>
          )}
      <div style={{ color: '#666' }}>{useCustomer ? 'Showing transactions for customer ' + customerId : 'Showing all transactions. Use Customer ID and Load to search a specific customer.'}</div>
        </div>

        <div style={{ marginTop: 14 }}>
          {loading ? <div>Loading...</div> : (
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                    <tr style={{ textAlign:'left', borderBottom: '1px solid #e5e7eb' }}>
                      <th style={{ padding:8 }}>Date</th>
                      <th style={{ padding:8 }}>Type</th>
                      <th style={{ padding:8 }}>Amount</th>
                      <th style={{ padding:8 }}>ID</th>
                      <th style={{ padding:8 }}>Source</th>
                    </tr>
                  </thead>
              <tbody>
        {transactions.map(tx => (
                  <tr key={tx.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                    <td style={{ padding:8 }}>{tx.date ? new Date(tx.date).toLocaleString() : '-'}</td>
                    <td style={{ padding:8 }}>{
                      tx.type === 'transfer-in' ? 'Transfer (in)'
                      : tx.type === 'transfer-out' ? 'Transfer (out)'
                      : tx.type
                    }</td>
                    <td style={{ padding:8 }}>{typeof tx.amount === 'number' ? tx.amount.toLocaleString() : tx.amount}</td>
          <td style={{ padding:8 }}>{tx.customer_id || tx.id}</td>
            <td style={{ padding:8 }}>{tx.source || '-'}</td>
                  </tr>
        ))}
          {transactions.length === 0 && <tr><td colSpan={5} style={{ padding:12, color:'#6b7280' }}>No transactions found</td></tr>}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
