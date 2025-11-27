import { useEffect, useState } from 'react';

export default function BranchList({ onClose }) {
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(false);
  const [branches, setBranches] = useState([]);

  useEffect(() => {
    fetchList();
  }, []);

  const fetchList = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      const res = await fetch('/branches?' + params.toString());
      const data = await res.json();
      setBranches(Array.isArray(data.branches) ? data.branches : []);
    } catch (e) {
      setBranches([]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', background: '#fff', width: '85%', maxWidth: 1000, borderRadius: 8, padding: 18, overflow: 'auto' }}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
        <h3 style={{ margin:0 }}>Branches</h3>
        <button onClick={() => onClose && onClose()} style={{ background:'#ff5252', color:'#fff', border:'none', padding:'8px 12px', borderRadius:8, cursor:'pointer' }}>Close</button>
      </div>

      <div style={{ display:'flex', gap:8, marginTop:12, alignItems:'center' }}>
        <input placeholder="Search branch name/city/id" value={q} onChange={e => setQ(e.target.value)} style={{ padding:8, flex:1 }} />
        <button onClick={fetchList} style={{ padding:'8px 12px' }}>Search</button>
      </div>

      <div style={{ marginTop:12 }}>
        {loading ? <div>Loading...</div> : (
          <table style={{ width:'100%', borderCollapse:'collapse' }}>
            <thead>
              <tr style={{ textAlign:'left', borderBottom:'1px solid #e5e7eb' }}>
                <th style={{ padding:8 }}>Name</th>
                <th style={{ padding:8 }}>Branch ID</th>
                <th style={{ padding:8 }}>City</th>
                <th style={{ padding:8 }}>Phone</th>
                <th style={{ padding:8 }}>Manager</th>
              </tr>
            </thead>
            <tbody>
              {branches.map(b => (
                <tr key={b.branch_id} style={{ borderBottom:'1px solid #f3f4f6' }}>
                  <td style={{ padding:8 }}>{b.name || b.branch_name}</td>
                  <td style={{ padding:8 }}>{b.branch_id}</td>
                  <td style={{ padding:8 }}>{b.city}</td>
                  <td style={{ padding:8 }}>{b.phone}</td>
                  <td style={{ padding:8 }}>{b.manager_employee_id}</td>
                </tr>
              ))}
              {branches.length === 0 && <tr><td colSpan={5} style={{ padding:12, color:'#6b7280' }}>No branches found</td></tr>}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
