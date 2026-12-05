import { useCallback, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { api } from './api.js';

// Loads orders once, then keeps them current from WebSocket events.
export function useOrders(token, onEvent) {
  const [orders, setOrders] = useState({});
  const [live, setLive] = useState(false);
  const [error, setError] = useState('');
  const handler = useRef(onEvent);
  handler.current = onEvent;

  const upsert = useCallback((order) => setOrders((prev) => ({ ...prev, [order.id]: order })), []);

  useEffect(() => {
    let cancelled = false;
    api('/orders?limit=100')
      .then(({ orders: list }) => {
        if (!cancelled) setOrders(Object.fromEntries(list.map((o) => [o.id, o])));
      })
      .catch((e) => !cancelled && setError(e.message));

    const socket = io({ auth: { token } });
    socket.on('connect', () => setLive(true));
    socket.on('disconnect', () => setLive(false));
    socket.on('order:new', (o) => { upsert(o); handler.current?.('new', o); });
    socket.on('order:updated', (o) => { upsert(o); handler.current?.('updated', o); });
    return () => { cancelled = true; socket.close(); };
  }, [token, upsert]);

  return { orders: Object.values(orders).sort((a, b) => a.id - b.id), live, error, upsert };
}
