import { useEffect, useState } from "react";

export default function CustomerManagement({ onClose }) {
  const [loading, setLoading] = useState(true);
  const [customers, setCustomers] = useState([]);
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState({});
  const [showCreate, setShowCreate] = useState(false);
  const [showUpdate, setShowUpdate] = useState(false);
  const [query, setQuery] = useState('');
  const [error, setError] = useState(null);
  const [createdResult, setCreatedResult] = useState(null);

  useEffect(() => {
    fetchList();
  }, []);

  const fetchList = async (q) => {
    setLoading(true);
    try {
      const url = q ? `/customers?q=${encodeURIComponent(q)}` : '/customers';
      const res = await fetch(url);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'fetch-failed');
      setCustomers(data.customers || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const viewCustomer = async (id) => {
    setError(null);
    try {
      const res = await fetch(`/customers/${id}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'fetch-failed');
      setSelected(data.customer);
      setForm({ name: data.customer.name || '', email: data.customer.email || '', phone: data.customer.phone || '', address: data.customer.address || '' });
    } catch (e) {
      setError(e.message);
    }
  };

  const createCustomer = async () => {
    setError(null);
    if (!form.customer_id || !form.name) return setError('customer_id and name required');
    try {
  const res = await fetch('/customers', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'create-failed');
      // store created record ids so UI can show them
      setCreatedResult(data);
      await fetchList();
      setForm({});
    } catch (e) {
      setError(e.message);
    }
  };

  const updateCustomer = async () => {
    setError(null);
    if (!selected) return;
    try {
      const res = await fetch(`/customers/${selected.customer_id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'update-failed');
      await viewCustomer(selected.customer_id);
      await fetchList();
    } catch (e) {
      setError(e.message);
    }
  };

  return (
    <div style={{
      minHeight: '85vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 32
    }}>
      <div style={{
        width: '100%',
        maxWidth: 1400,
        minHeight: 680,
        background: 'linear-gradient(180deg,#ffffff,#fbfdff)',
        borderRadius: 14,
        boxShadow: '0 22px 80px rgba(8,15,30,0.55)',
        padding: 32,
        color: '#111',
        fontSize: 18,
        lineHeight: 1.4
      }}>
        {/* created result notice */}
        {createdResult && (
          <div style={{ marginBottom: 12, padding: 12, background: '#f8fafc', border: '1px solid #e6eef6', borderRadius: 8 }}>
            <div style={{ fontWeight: 800, marginBottom: 6 }}>Created</div>
            <div style={{ fontSize: 14 }}>Customer ID: <strong>{createdResult.customer_id}</strong></div>
            <div style={{ fontSize: 14 }}>Account ID: <strong>{createdResult.account_id || '-'}</strong></div>
            {createdResult.account_number && (
              <div style={{ fontSize: 14 }}>Account Number: <strong>{createdResult.account_number}</strong></div>
            )}
            <div style={{ fontSize: 14, marginTop: 6 }}>Cards:</div>
            <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
              {createdResult.cards && createdResult.cards.length ? createdResult.cards.map(c => (
                <div key={c.id} style={{ padding: 8, background: '#fff', borderRadius: 8, border: '1px solid #e6eef6' }}>
                  <div style={{ fontSize: 13, color: '#6b7280' }}>ID: {c.id}</div>
                  <div style={{ fontWeight: 700 }}>{c.number ? ("**** **** **** " + String(c.number).slice(-4)) : '—'}</div>
                </div>
              )) : <div style={{ padding: 8 }}>-</div>}
            </div>
            <div style={{ marginTop: 8, display: 'flex', gap: 8 }}>
              <button onClick={() => setCreatedResult(null)} style={{ padding: '8px 10px' }}>Dismiss</button>
              <button onClick={() => { setCreatedResult(null); fetchList(); if (createdResult && createdResult.customer_id) viewCustomer(createdResult.customer_id); }} style={{ padding: '8px 10px', background: '#1f6feb', color: '#fff', border: 'none', borderRadius: 6 }}>View customer</button>
            </div>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0, fontSize: 28, fontWeight: 800 }}>Customer Management</h2>
          <button onClick={() => onClose && onClose()} style={{ background: '#ff5252', color: '#fff', border: 'none', padding: '10px 16px', borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>Close</button>
        </div>

        <div style={{ display: 'flex', gap: 22, marginTop: 18 }}>
          <div style={{ width: 420 }}>
            <div style={{ marginBottom: 10 }}>
              <input placeholder="Search id or name" value={query} onChange={e => setQuery(e.target.value)} style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid #e0e6ef', fontSize: 14 }} />
              <div style={{ marginTop: 10, display: 'flex', gap: 8 }}>
                <button onClick={() => fetchList(query)} style={{ padding: '8px 12px', background: '#1f6feb', color: '#fff', border: 'none', borderRadius: 8, cursor: 'pointer' }}>Search</button>
                <button onClick={() => { setQuery(''); fetchList(); }} style={{ padding: '8px 12px', border: '1px solid #ddd', borderRadius: 8, background: '#fff', cursor: 'pointer' }}>Clear</button>
              </div>
            </div>

            <div style={{ maxHeight: 620, overflow: 'auto', borderRadius: 8, border: '1px solid #f0f3f7', background: '#fff' }}>
              {loading && <p style={{ padding: 12 }}>Loading...</p>}
              {!loading && customers.map(c => (
                <div key={c.customer_id} onClick={() => viewCustomer(c.customer_id)} style={{ padding: 14, borderBottom: '1px solid #f5f7fb', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 6, background: selected && selected.customer_id === c.customer_id ? '#f0f7ff' : '#fff' }}>
                  <div style={{ fontWeight: 800, fontSize: 20 }}>{c.name || c.customer_id}</div>
                  <div style={{ fontSize: 13, color: '#6b7280' }}>{c.customer_id} • {c.email || '-'}</div>
                </div>
              ))}
            </div>

            {/* Create/Update buttons moved to bottom bar for better layout */}
          </div>

          <div style={{ flex: 1 }}>
            {error && <div style={{ color: 'crimson', marginBottom: 8 }}>{error}</div>}

            {selected ? (
              <div>
                <h3 style={{ textAlign: 'center', marginBottom: 12, fontSize: 22 }}>{selected.name} <div style={{ fontSize: 13, color: '#6b7280', fontWeight: 600 }}>{selected.customer_id} • {selected.email}</div></h3>

                {/* Create Account button removed: accounts are created automatically with new customers */}

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, alignItems: 'start' }}>
                  <div style={{ padding: 14, background: '#fff', borderRadius: 8, boxShadow: 'inset 0 -1px 0 rgba(0,0,0,0.02)' }}>
                    <div style={{ fontWeight: 800, marginBottom: 8, fontSize: 14 }}>Name</div>
                    <div style={{ fontSize: 20 }}>{selected.name}</div>
                  </div>
                  <div style={{ padding: 14, background: '#fff', borderRadius: 8 }}>
                    <div style={{ fontWeight: 800, marginBottom: 8, fontSize: 14 }}>Email</div>
                    <div style={{ fontSize: 20 }}>{selected.email}</div>
                  </div>

                  <div style={{ padding: 14, background: '#fff', borderRadius: 8 }}>
                    <div style={{ fontWeight: 800, marginBottom: 8, fontSize: 14 }}>Phone</div>
                    <div style={{ fontSize: 20 }}>{selected.phone}</div>
                  </div>
                  <div style={{ padding: 14, background: '#fff', borderRadius: 8 }}>
                    <div style={{ fontWeight: 800, marginBottom: 8, fontSize: 14 }}>Address</div>
                    <div style={{ fontSize: 20 }}>{selected.address}</div>
                  </div>
                </div>

                {/* Accounts and cards */}
                <div style={{ marginTop: 18 }}>
                  <h4 style={{ marginBottom: 10 }}>Accounts</h4>
                  {selected.accounts && selected.accounts.length ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {selected.accounts.map(ac => (
                        <div key={ac.account_id} style={{ padding: 12, borderRadius: 8, background: '#fff', border: '1px solid #f0f3f7' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div>
                              <div style={{ fontWeight: 800 }}>Account {ac.account_id}</div>
                              <div style={{ fontSize: 13, color: '#6b7280' }}>{ac.account_number ? `Acct #: ${ac.account_number}` : ''}</div>
                            </div>
                            <div style={{ textAlign: 'right' }}>
                              <div style={{ fontWeight: 800 }}>{typeof ac.balance !== 'undefined' ? parseFloat(ac.balance).toFixed(2) : '-'}</div>
                              <div style={{ fontSize: 12, color: '#6b7280' }}>{ac.opened_date ? new Date(ac.opened_date).toLocaleDateString() : ''}</div>
                            </div>
                          </div>
                          <div style={{ marginTop: 8 }}>
                            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>Cards</div>
                            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                              {(ac.cards && ac.cards.length) ? ac.cards.map(card => (
                                <div key={card.card_id} style={{ padding: 8, borderRadius: 8, background: '#fafafa', border: '1px solid #eee' }}>
                                  <div style={{ fontSize: 13, color: '#6b7280' }}>ID: {card.card_id}</div>
                                  <div style={{ fontWeight: 700 }}>{card.card_number ? ('**** **** **** ' + String(card.card_number).slice(-4)) : '—'}</div>
                                </div>
                              )) : <div style={{ color: '#6b7280' }}>No cards</div>}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div style={{ color: '#6b7280' }}>No accounts on file</div>
                  )}
                </div>
              </div>
            ) : (
              <div style={{ textAlign: 'center', color: '#6b7280', paddingTop: 40 }}>Select a customer on the left to see details</div>
            )}
          </div>
        </div>

        {/* bottom Create/Update bar */}
        <div style={{ marginTop: 20, display: 'flex', justifyContent: 'center', gap: 14 }}>
          <button onClick={() => { setForm({}); setShowCreate(true); }} style={{ padding: '14px 18px', borderRadius: 10, background: '#06b6d4', color: '#fff', border: 'none', cursor: 'pointer', fontSize: 18, minWidth: 160, fontWeight: 700 }}>Create</button>
          <button onClick={() => { if (!selected) return setError('Select a customer to update'); setForm({ name: selected?.name || '', email: selected?.email || '', phone: selected?.phone || '', address: selected?.address || '' }); setShowUpdate(true); }} style={{ padding: '14px 18px', borderRadius: 10, background: '#374151', color: '#fff', border: 'none', cursor: 'pointer', fontSize: 18, minWidth: 160, fontWeight: 700 }}>Update</button>
        </div>

        {/* Create Modal */}
        {showCreate && (
          <div style={{ position: 'fixed', left: 0, top: 0, right: 0, bottom: 0, background: 'rgba(10,12,16,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 60 }}>
            <div style={{ background: '#fff', padding: 20, borderRadius: 10, width: 680, boxShadow: '0 12px 40px rgba(10,12,16,0.35)' }}>
              <h3 style={{ marginTop: 0 }}>Create Customer</h3>
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <input placeholder="Customer ID" value={form.customer_id || ''} onChange={e => setForm({ ...form, customer_id: e.target.value })} style={{ padding: 10, borderRadius: 8, border: '1px solid #e6eef6' }} />
                <input placeholder="Name" value={form.name || ''} onChange={e => setForm({ ...form, name: e.target.value })} style={{ padding: 10, borderRadius: 8, border: '1px solid #e6eef6', flex: 1 }} />
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <input placeholder="Email" value={form.email || ''} onChange={e => setForm({ ...form, email: e.target.value })} style={{ padding: 10, borderRadius: 8, border: '1px solid #e6eef6', flex: 1 }} />
                <input placeholder="Phone" value={form.phone || ''} onChange={e => setForm({ ...form, phone: e.target.value })} style={{ padding: 10, borderRadius: 8, border: '1px solid #e6eef6', width: 220 }} />
              </div>
              {/* account/cards creation is automatic */}
              <div style={{ marginTop: 8 }}>
                <input placeholder="Address" value={form.address || ''} onChange={e => setForm({ ...form, address: e.target.value })} style={{ width: '100%', padding: 10, borderRadius: 8, border: '1px solid #e6eef6' }} />
              </div>
              <div style={{ marginTop: 14, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button onClick={() => setShowCreate(false)} style={{ padding: '10px 14px', borderRadius: 8 }}>Cancel</button>
                <button onClick={async () => { await createCustomer(); setShowCreate(false); }} style={{ padding: '10px 14px', borderRadius: 8, background: '#06b6d4', color: '#fff', border: 'none' }}>Create</button>
              </div>
            </div>
          </div>
        )}

        {/* Update Modal */}
        {showUpdate && (
          <div style={{ position: 'fixed', left: 0, top: 0, right: 0, bottom: 0, background: 'rgba(10,12,16,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 60 }}>
            <div style={{ background: '#fff', padding: 20, borderRadius: 10, width: 680, boxShadow: '0 12px 40px rgba(10,12,16,0.35)' }}>
              <h3 style={{ marginTop: 0 }}>Update Customer {selected ? selected.customer_id : ''}</h3>
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <input placeholder="Name" value={form.name || ''} onChange={e => setForm({ ...form, name: e.target.value })} style={{ padding: 10, borderRadius: 8, border: '1px solid #e6eef6', flex: 1 }} />
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <input placeholder="Email" value={form.email || ''} onChange={e => setForm({ ...form, email: e.target.value })} style={{ padding: 10, borderRadius: 8, border: '1px solid #e6eef6', flex: 1 }} />
                <input placeholder="Phone" value={form.phone || ''} onChange={e => setForm({ ...form, phone: e.target.value })} style={{ padding: 10, borderRadius: 8, border: '1px solid #e6eef6', width: 220 }} />
              </div>
              <div style={{ marginTop: 8 }}>
                <input placeholder="Address" value={form.address || ''} onChange={e => setForm({ ...form, address: e.target.value })} style={{ width: '100%', padding: 10, borderRadius: 8, border: '1px solid #e6eef6' }} />
              </div>
              <div style={{ marginTop: 14, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button onClick={() => setShowUpdate(false)} style={{ padding: '10px 14px', borderRadius: 8 }}>Cancel</button>
                <button onClick={async () => { await updateCustomer(); setShowUpdate(false); }} style={{ padding: '10px 14px', borderRadius: 8, background: '#374151', color: '#fff', border: 'none' }}>Update</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
