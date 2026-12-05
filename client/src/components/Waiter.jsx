import { useMemo, useState } from 'react';
import { api, money } from '../api.js';
import OrderCard from './OrderCard.jsx';

export default function Waiter({ orders, upsert, menu }) {
  const [table, setTable] = useState('');
  const [cart, setCart] = useState({}); // menu_item_id -> { qty, note }
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const categories = useMemo(() => {
    const map = {};
    menu.forEach((m) => { (map[m.category] ||= []).push(m); });
    return map;
  }, [menu]);

  const lines = menu.filter((m) => cart[m.id]?.qty > 0);
  const total = lines.reduce((sum, m) => sum + m.price * cart[m.id].qty, 0);

  const change = (id, delta) =>
    setCart((c) => {
      const qty = Math.max(0, (c[id]?.qty || 0) + delta);
      return { ...c, [id]: { ...c[id], qty } };
    });
  const setNote = (id, note) => setCart((c) => ({ ...c, [id]: { ...c[id], note } }));

  async function place() {
    setError('');
    setBusy(true);
    try {
      const { order } = await api('/orders', {
        method: 'POST',
        body: {
          table_no: Number(table),
          items: lines.map((m) => ({ menu_item_id: m.id, quantity: cart[m.id].qty, note: cart[m.id].note || '' })),
        },
      });
      upsert(order);
      setCart({});
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function move(order, status) {
    try {
      const { order: updated } = await api(`/orders/${order.id}/status`, { method: 'PATCH', body: { status } });
      upsert(updated);
    } catch (e) {
      setError(e.message);
    }
  }

  const mine = [...orders].reverse();
  const active = mine.filter((o) => ['placed', 'preparing', 'ready'].includes(o.status));
  const done = mine.filter((o) => ['served', 'cancelled'].includes(o.status)).slice(0, 5);

  return (
    <div className="split">
      <section className="card">
        <h2>New order</h2>
        <label className="field">
          Table number
          <input type="number" min="1" value={table} onChange={(e) => setTable(e.target.value)} placeholder="e.g. 7" />
        </label>

        {Object.entries(categories).map(([cat, items]) => (
          <div key={cat} className="category">
            <h3>{cat}</h3>
            {items.map((m) => (
              <div key={m.id} className={`menu-row${m.available ? '' : ' off'}`}>
                <div className="grow">
                  <div>{m.name} <span className="muted">{money(m.price)}</span></div>
                  {!m.available && <div className="note">Not available right now</div>}
                  {cart[m.id]?.qty > 0 && (
                    <input className="note-input" placeholder="Note for kitchen (optional)" maxLength={150}
                      value={cart[m.id].note || ''} onChange={(e) => setNote(m.id, e.target.value)} />
                  )}
                </div>
                <div className="qty">
                  <button aria-label={`Remove one ${m.name}`} onClick={() => change(m.id, -1)} disabled={!cart[m.id]?.qty}>−</button>
                  <span>{cart[m.id]?.qty || 0}</span>
                  <button aria-label={`Add one ${m.name}`} onClick={() => change(m.id, 1)} disabled={!m.available}>+</button>
                </div>
              </div>
            ))}
          </div>
        ))}
        {menu.length === 0 && <p className="muted">The menu is empty. Ask the admin to add dishes.</p>}

        {error && <div className="error" role="alert">{error}</div>}
        <div className="place-bar">
          <strong>{money(total)}</strong>
          <button className="primary" disabled={busy || !table || lines.length === 0} onClick={place}>
            Send to kitchen
          </button>
        </div>
      </section>

      <section>
        <h2>My orders</h2>
        {active.length === 0 && <p className="muted">No active orders.</p>}
        {active.map((o) => (
          <OrderCard key={o.id} order={o} showTotal
            actions={[
              ...(o.status === 'placed' ? [{ label: 'Cancel', kind: 'danger', run: () => move(o, 'cancelled') }] : []),
              ...(o.status === 'ready' ? [{ label: 'Mark served', kind: 'primary', run: () => move(o, 'served') }] : []),
            ]} />
        ))}
        {done.length > 0 && <h3>Recently finished</h3>}
        {done.map((o) => <OrderCard key={o.id} order={o} showTotal />)}
      </section>
    </div>
  );
}
