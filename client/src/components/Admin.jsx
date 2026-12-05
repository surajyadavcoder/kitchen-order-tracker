import { useEffect, useState } from 'react';
import { api, money } from '../api.js';

function MenuManager({ menu, setMenu }) {
  const [form, setForm] = useState({ name: '', category: '', price: '' });
  const [error, setError] = useState('');

  async function add(e) {
    e.preventDefault();
    setError('');
    try {
      const { item } = await api('/menu', { method: 'POST', body: { ...form, price: Number(form.price) } });
      setMenu((m) => [...m, item]);
      setForm({ name: '', category: form.category, price: '' });
    } catch (err) {
      setError(err.message);
    }
  }

  async function patch(item, body) {
    try {
      const { item: updated } = await api(`/menu/${item.id}`, { method: 'PATCH', body });
      setMenu((m) => m.map((x) => (x.id === updated.id ? updated : x)));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section className="card">
      <h2>Menu</h2>
      <form className="row" onSubmit={add}>
        <input placeholder="Dish name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        <input placeholder="Category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} required />
        <input type="number" min="0" step="0.5" placeholder="Price" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} required />
        <button className="primary">Add</button>
      </form>
      {error && <div className="error" role="alert">{error}</div>}
      <table>
        <thead><tr><th>Dish</th><th>Category</th><th>Price</th><th>Available</th></tr></thead>
        <tbody>
          {menu.map((m) => (
            <tr key={m.id}>
              <td>{m.name}</td>
              <td>{m.category}</td>
              <td>
                <input className="price" type="number" min="0" step="0.5" defaultValue={m.price}
                  onBlur={(e) => Number(e.target.value) !== m.price && patch(m, { price: Number(e.target.value) })} />
              </td>
              <td><input type="checkbox" checked={!!m.available} onChange={() => patch(m, { available: !m.available })} aria-label={`${m.name} available`} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function Report() {
  const [report, setReport] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api('/reports/daily').then(setReport).catch((e) => setError(e.message)); }, []);
  if (error) return <div className="error">{error}</div>;
  if (!report) return <p className="muted">Loading…</p>;
  const s = report.orders_by_status;
  return (
    <section className="card">
      <h2>Today ({report.date})</h2>
      <div className="stats">
        <div><span className="big">{money(report.revenue_served)}</span><span className="muted">Revenue (served orders)</span></div>
        <div><span className="big">{Object.values(s).reduce((a, b) => a + b, 0)}</span><span className="muted">Orders placed</span></div>
        <div><span className="big">{report.avg_minutes_to_ready ?? '–'}</span><span className="muted">Avg minutes to ready</span></div>
        <div><span className="big">{s.cancelled || 0}</span><span className="muted">Cancelled</span></div>
      </div>
      <h3>Top dishes</h3>
      {report.top_items.length === 0 ? <p className="muted">No orders yet today.</p> : (
        <ol>{report.top_items.map((i) => <li key={i.name}>{i.name} <span className="muted">× {i.quantity}</span></li>)}</ol>
      )}
    </section>
  );
}

function Staff() {
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'waiter' });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function create(e) {
    e.preventDefault();
    setError(''); setMessage('');
    try {
      const { user } = await api('/users', { method: 'POST', body: form });
      setMessage(`Created ${user.role} account for ${user.name}.`);
      setForm({ name: '', email: '', password: '', role: form.role });
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section className="card">
      <h2>Add staff</h2>
      <form className="stack" onSubmit={create}>
        <input placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        <input type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
        <input type="password" placeholder="Temporary password (8+ characters)" minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
        <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
          <option value="waiter">Waiter</option>
          <option value="chef">Chef</option>
          <option value="admin">Admin</option>
        </select>
        <button className="primary">Create account</button>
      </form>
      {message && <div className="ok">{message}</div>}
      {error && <div className="error" role="alert">{error}</div>}
    </section>
  );
}

export default function Admin({ menu, setMenu, view }) {
  if (view === 'menu') return <MenuManager menu={menu} setMenu={setMenu} />;
  if (view === 'report') return <Report />;
  return <Staff />;
}
