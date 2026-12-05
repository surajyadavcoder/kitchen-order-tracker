import { useCallback, useEffect, useState } from 'react';
import { api, setToken } from './api.js';
import { useOrders } from './useOrders.js';
import Login from './components/Login.jsx';
import Waiter from './components/Waiter.jsx';
import Kitchen from './components/Kitchen.jsx';
import Admin from './components/Admin.jsx';

const safeStorage = {
  get: () => { try { return JSON.parse(localStorage.getItem('kot-session')); } catch { return null; } },
  set: (v) => { try { v ? localStorage.setItem('kot-session', JSON.stringify(v)) : localStorage.removeItem('kot-session'); } catch { /* storage unavailable */ } },
};

export default function App() {
  const [session, setSession] = useState(() => {
    const saved = safeStorage.get();
    if (saved) setToken(saved.token);
    return saved;
  });

  const login = ({ user, token }) => {
    setToken(token);
    const s = { user, token };
    safeStorage.set(s);
    setSession(s);
  };
  const logout = useCallback(() => { setToken(null); safeStorage.set(null); setSession(null); }, []);

  if (!session) return <main className="center"><Login onLogin={login} /></main>;
  return <Shell session={session} logout={logout} />;
}

function Shell({ session, logout }) {
  const { user, token } = session;
  const [menu, setMenu] = useState([]);
  const [toast, setToast] = useState('');
  const tabs = user.role === 'admin'
    ? [['kitchen', 'Kitchen'], ['waiter', 'Take orders'], ['menu', 'Menu'], ['report', 'Report'], ['staff', 'Staff']]
    : user.role === 'chef' ? [['kitchen', 'Kitchen']] : [['waiter', 'Take orders']];
  const [tab, setTab] = useState(tabs[0][0]);

  const onEvent = useCallback((kind, order) => {
    if (user.role !== 'waiter') return;
    if (kind === 'updated' && order.status === 'ready') setToast(`Table ${order.table_no} is ready to serve`);
  }, [user.role]);

  const { orders, live, error, upsert } = useOrders(token, onEvent);

  useEffect(() => {
    api('/menu').then(({ items }) => setMenu(items)).catch(() => {});
  }, []);
  // Waiters need fresh availability when the kitchen switches a dish off.
  useEffect(() => {
    if (user.role !== 'waiter') return undefined;
    const t = setInterval(() => api('/menu').then(({ items }) => setMenu(items)).catch(() => {}), 20000);
    return () => clearInterval(t);
  }, [user.role]);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(''), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  return (
    <>
      <header className="topbar">
        <strong>Kitchen Order Tracker</strong>
        <nav>
          {tabs.map(([id, label]) => (
            <button key={id} className={`tab${tab === id ? ' active' : ''}`} onClick={() => setTab(id)}>{label}</button>
          ))}
        </nav>
        <span className="who">
          <span className={`dot${live ? ' live' : ''}`} title={live ? 'Live' : 'Reconnecting'} />
          {user.name} ({user.role})
          <button className="link" onClick={logout}>Log out</button>
        </span>
      </header>
      {toast && <div className="toast" role="status">{toast}</div>}
      <main>
        {error && <div className="error" role="alert">{error}</div>}
        {tab === 'kitchen' && <Kitchen orders={orders} upsert={upsert} menu={menu} setMenu={setMenu} canServe={user.role === 'admin'} />}
        {tab === 'waiter' && <Waiter orders={orders} upsert={upsert} menu={menu} />}
        {['menu', 'report', 'staff'].includes(tab) && <Admin view={tab} menu={menu} setMenu={setMenu} />}
      </main>
    </>
  );
}
