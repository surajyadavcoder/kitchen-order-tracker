import { api } from '../api.js';
import OrderCard from './OrderCard.jsx';

const COLUMNS = [
  ['placed', 'New', 'preparing', 'Start cooking'],
  ['preparing', 'Cooking', 'ready', 'Mark ready'],
  ['ready', 'Ready to serve', null, null],
];

export default function Kitchen({ orders, upsert, menu, setMenu, canServe }) {
  async function move(order, status) {
    try {
      const { order: updated } = await api(`/orders/${order.id}/status`, { method: 'PATCH', body: { status } });
      upsert(updated);
    } catch (e) {
      alert(e.message);
    }
  }

  async function toggle(item) {
    try {
      const { item: updated } = await api(`/menu/${item.id}`, { method: 'PATCH', body: { available: !item.available } });
      setMenu((m) => m.map((x) => (x.id === updated.id ? updated : x)));
    } catch (e) {
      alert(e.message);
    }
  }

  return (
    <>
      <div className="board">
        {COLUMNS.map(([status, title, next, label]) => {
          const list = orders.filter((o) => o.status === status);
          return (
            <section key={status}>
              <h2>{title} <span className="count">{list.length}</span></h2>
              {list.length === 0 && <p className="muted">Nothing here.</p>}
              {list.map((o) => (
                <OrderCard key={o.id} order={o}
                  actions={
                    next ? [{ label, kind: 'primary', run: () => move(o, next) }]
                    : canServe ? [{ label: 'Mark served', run: () => move(o, 'served') }] : []
                  } />
              ))}
            </section>
          );
        })}
      </div>

      <section className="card availability">
        <h2>Out of stock?</h2>
        <p className="muted">Switch a dish off and waiters can no longer order it.</p>
        <div className="chips">
          {menu.map((m) => (
            <button key={m.id} className={`chip${m.available ? '' : ' off'}`} onClick={() => toggle(m)}>
              {m.name}{m.available ? '' : ' (off)'}
            </button>
          ))}
        </div>
      </section>
    </>
  );
}
