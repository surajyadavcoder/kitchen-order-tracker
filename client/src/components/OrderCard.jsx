import { useEffect, useState } from 'react';
import { minutesSince, money } from '../api.js';

export default function OrderCard({ order, actions = [], showTotal = false }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30000);
    return () => clearInterval(t);
  }, []);

  const waiting = order.status === 'served' || order.status === 'cancelled' ? null : minutesSince(order.placed_at);
  const late = waiting !== null && waiting >= 15;

  return (
    <article className={`order status-${order.status}${late ? ' late' : ''}`}>
      <header>
        <strong>Table {order.table_no}</strong>
        <span className="muted">#{order.id}</span>
      </header>
      <ul>
        {order.items.map((i, idx) => (
          <li key={idx}>
            {i.quantity} × {i.name}
            {i.note && <div className="note">{i.note}</div>}
          </li>
        ))}
      </ul>
      <footer>
        <span className="muted">
          {waiting !== null ? `${waiting} min ago` : order.status}
          {order.waiter_name ? ` · ${order.waiter_name}` : ''}
          {showTotal ? ` · ${money(order.total)}` : ''}
        </span>
        <span className="actions">
          {actions.map((a) => (
            <button key={a.label} className={a.kind || ''} onClick={a.run}>{a.label}</button>
          ))}
        </span>
      </footer>
    </article>
  );
}
