import { useEffect, useState } from "react";

export default function MyAccount({ customerId, onClose }) {
  const [loading, setLoading] = useState(true);
  const [account, setAccount] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        const res = await fetch(`/account/transactions?customer_id=${customerId}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'fetch-failed');
        setAccount(data.account);
        setTransactions(data.transactions || []);
      } catch (e) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    };
    if (customerId) fetchData();
  }, [customerId]);

  const formatAmount = (v) => {
    if (typeof v !== 'number') v = Number(v) || 0;
    return v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  return (
    <div style={{
      background: '#ffffff',
      color: '#111',
      padding: 28,
      borderRadius: 12,
      minWidth: 620,
      maxWidth: 960,
      minHeight: 520,
      margin: '20px auto',
      boxShadow: '0 12px 40px rgba(0,0,0,0.35)'
    }}>
      <div style={{ textAlign: 'center', marginBottom: 8 }}>
        <h2 style={{ margin: '8px 0', fontSize: 28 }}>My Account</h2>
      </div>

      {loading && <p style={{ textAlign: 'center' }}>Loading...</p>}
      {error && <p style={{ color: 'red', textAlign: 'center' }}>{error}</p>}

      {!loading && !error && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 20px', borderRadius: 10, background: '#f7f7f8', marginBottom: 18 }}>
            <div>
              <div style={{ fontSize: 15, color: '#666' }}>Account</div>
              <div style={{ fontWeight: 900, fontSize: 46, letterSpacing: '0.8px' }}>{account ? account.account_id : 'No account'}</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 15, color: '#666' }}>Current balance</div>
              <div style={{ fontWeight: 900, fontSize: 64, color: '#111', letterSpacing: '0.6px' }}>{account ? formatAmount(Number(account.balance)) : '-'}</div>
            </div>
          </div>

          <h4 style={{ marginTop: 6, marginBottom: 8 }}>Transactions</h4>

          <div style={{ maxHeight: 260, overflow: 'auto', borderRadius: 8 }}>
            {transactions.length === 0 && <p style={{ textAlign: 'center', color: '#666' }}>No transactions found.</p>}

            {transactions.length > 0 && (
              <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: '0 8px' }}>
                <thead>
                  <tr style={{ textAlign: 'left', color: '#333' }}>
                    <th style={{ padding: '8px 12px', fontWeight: 700 }}>Date</th>
                    <th style={{ padding: '8px 12px', fontWeight: 700 }}>Time</th>
                    <th style={{ padding: '8px 12px', fontWeight: 700 }}>Type</th>
                    <th style={{ padding: '8px 12px', fontWeight: 700, textAlign: 'right' }}>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.map((t, idx) => {
                    const d = t.date ? new Date(t.date) : null;
                    const dateStr = d ? d.toLocaleDateString() : '-';
                    const timeStr = d ? d.toLocaleTimeString() : '-';
                    const rowBg = idx % 2 === 0 ? '#fff' : '#fbfbfb';
                    return (
                      <tr key={t.id} style={{ background: rowBg, boxShadow: 'inset 0 -1px 0 rgba(0,0,0,0.03)' }}>
                        <td style={{ padding: '10px 12px', verticalAlign: 'middle' }}>{dateStr}</td>
                        <td style={{ padding: '10px 12px', verticalAlign: 'middle' }}>{timeStr}</td>
                        <td style={{ padding: '10px 12px', verticalAlign: 'middle' }}>{
                          t.type === 'transfer-in' ? 'Transfer (in)'
                          : t.type === 'transfer-out' ? 'Transfer (out)'
                          : t.type
                        }</td>
                        <td style={{ padding: '10px 12px', verticalAlign: 'middle', textAlign: 'right' }}>{formatAmount(Number(t.amount))}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          <div style={{ marginTop: 20, display: 'flex', justifyContent: 'center' }}>
            <button
              onClick={() => onClose && onClose()}
              style={{
                background: '#1f6feb',
                color: '#fff',
                border: 'none',
                padding: '14px 36px',
                borderRadius: 10,
                fontSize: 18,
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
