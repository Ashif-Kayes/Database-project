import { useState, useEffect } from 'react';

export default function EmployeeDirectory({ onClose }) {
  const [q, setQ] = useState(''); // Employee ID only
  const [loading, setLoading] = useState(false);
  const [employees, setEmployees] = useState([]);

  // Load full list on open, but keep search-by-ID behavior.
  const fetchAll = async () => {
    setLoading(true);
    try {
      const res = await fetch('/employees');
      if (!res.ok) {
        setEmployees([]);
      } else {
        const data = await res.json();
        setEmployees(data.employees || []);
      }
    } catch (e) {
      setEmployees([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchList = async () => {
    setLoading(true);
    try {
      const id = String(q || '').trim();
      if (!id) {
        setEmployees([]);
        setLoading(false);
        return;
      }
      const res = await fetch(`/employees/${encodeURIComponent(id)}`);
      if (!res.ok) {
        setEmployees([]);
      } else {
        const data = await res.json();
        setEmployees(data.employee ? [data.employee] : []);
      }
    } catch (e) {
      setEmployees([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchAll(); }, []);

  return (
    <div style={{ minHeight: '100vh', background: '#fff', width: '95%', maxWidth: 1200, borderRadius: 8, padding: 18, overflow: 'auto' }}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
        <h3 style={{ margin:0 }}>Employee Directory</h3>
        <button onClick={() => onClose && onClose()} style={{ background:'#ff5252', color:'#fff', border:'none', padding:'8px 12px', borderRadius:8, cursor:'pointer' }}>Close</button>
      </div>

      <div style={{ display:'flex', gap:8, marginTop:12, alignItems:'center' }}>
        <input placeholder="Enter Employee ID (or leave empty to show all)" value={q} onChange={e => setQ(e.target.value)} style={{ padding:8, flex:1 }} onKeyDown={e => { if (e.key === 'Enter') fetchList(); }} />
        <button onClick={fetchList} style={{ padding:'8px 12px' }}>Search</button>
        <button onClick={() => { setQ(''); fetchAll(); }} style={{ padding:'8px 12px' }}>Show All</button>
      </div>

      <div style={{ marginTop:12 }}>
        {loading ? <div>Loading...</div> : (
          <>
            <div style={{ marginBottom:8, color:'#374151' }}>{employees.length} employee(s)</div>
            <table style={{ width:'100%', borderCollapse:'collapse' }}>
            <thead>
              <tr style={{ textAlign:'left', borderBottom:'1px solid #e5e7eb' }}>
                <th style={{ padding:8 }}>ID</th>
                <th style={{ padding:8 }}>Name</th>
                <th style={{ padding:8 }}>Role</th>
                <th style={{ padding:8 }}>Branch</th>
                <th style={{ padding:8 }}>Email</th>
              </tr>
            </thead>
            <tbody>
              {employees.map(emp => (
                <tr key={emp.employee_id} style={{ borderBottom:'1px solid #f3f4f6' }}>
                  <td style={{ padding:8 }}>{emp.employee_id}</td>
                  <td style={{ padding:8 }}>{emp.name}</td>
                  <td style={{ padding:8 }}>{emp.role}</td>
                  <td style={{ padding:8 }}>{emp.branch_id}</td>
                  <td style={{ padding:8 }}>{emp.email}</td>
                </tr>
              ))}
              {employees.length === 0 && <tr><td colSpan={5} style={{ padding:12, color:'#6b7280' }}>No employees found</td></tr>}
            </tbody>
          </table>
          </>
        )}
      </div>
    </div>
  );
}
